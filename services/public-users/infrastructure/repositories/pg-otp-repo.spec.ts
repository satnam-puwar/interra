import { describe, it, beforeEach, afterAll, afterEach, expect } from 'vitest';
import { Kysely, PostgresDialect, CamelCasePlugin } from 'kysely';
import { Pool } from 'pg';
import { setupDatabaseSnapshot } from '../database/db-testcontainer';
import type { PublicUsersDB } from '../database/database';
import { PgOtpRepository } from './pg-otp-repo';
import { Otp } from '@domain/entities';
import { UUID } from '@intterra/shared-domain/value-objects';

function buildOtp(
  overrides: Partial<ConstructorParameters<typeof Otp>[0]> & { expiresInMs?: number } = {},
): Otp {
  const expiresInMs = overrides.expiresInMs ?? 5 * 60 * 1000; // 5 minutes default
  const otp = Otp.create({
    email: (overrides as any)?.email ?? `otp-user-${new UUID().attributes.value}@example.com`,
    otpCode: (overrides as any)?.otpCode ?? Math.floor(100000 + Math.random() * 900000).toString(),
    expiresAt: new Date(Date.now() + expiresInMs),
  });
  return otp;
}

describe('PgOtpRepository (public-users)', async () => {
  let db: Kysely<PublicUsersDB>;
  let repo: PgOtpRepository;
  const snapshot = await setupDatabaseSnapshot();
  const { pgContainer } = snapshot;

  afterAll(async () => {
    await pgContainer.stop();
  });

  afterEach(async () => {
    await db.destroy();
  });

  beforeEach(async () => {
    await pgContainer.restoreSnapshot();
    db = new Kysely<PublicUsersDB>({
      dialect: new PostgresDialect({ pool: new Pool(snapshot.connectionConfig) }),
      plugins: [new CamelCasePlugin()],
    });
    repo = new PgOtpRepository(db);
  });

  async function insertRawOtp(p: {
    id?: string;
    email: string;
    otpCode: string;
    expiresAt: Date;
    isUsed?: boolean;
    createdAt?: Date;
    updatedAt?: Date;
  }): Promise<void> {
    await db
      .insertInto('public_users.otps')
      .values({
        id: p.id ?? new UUID().attributes.value,
        email: p.email,
        otpCode: p.otpCode,
        expiresAt: p.expiresAt.toISOString(),
        isUsed: p.isUsed ?? false,
        createdAt: p.createdAt ?? new Date(),
        updatedAt: p.updatedAt ?? new Date(),
      })
      .execute();
  }

  it('saves a new OTP and retrieves by id', async () => {
    const otp = buildOtp();
    const saved = await repo.save(otp);
    expect(saved).toBeInstanceOf(Otp);

    const byId = await repo.findById(saved.id);
    expect(byId).not.toBeNull();
    expect(byId?.attributes.email).toBe(saved.attributes.email);
  });

  it('updates an existing OTP (mark as used)', async () => {
    const otp = buildOtp();
    const saved = await repo.save(otp);

    // mark as used in domain then persist
    saved.markAsUsed();
    const updated = await repo.save(saved);
    expect(updated.attributes.isUsed).toBe(true);

    const reloaded = await repo.findById(updated.id);
    expect(reloaded?.attributes.isUsed).toBe(true);
  });

  it('findByEmailAndCode returns only active, unused, non-expired OTP', async () => {
    const email = `active-${new UUID().attributes.value}@example.com`;
    const activeOtp = buildOtp({ email, otpCode: '111111' });
    await repo.save(activeOtp);

    // expired OTP (insert raw with past expiry)
    await insertRawOtp({
      email,
      otpCode: '222222',
      expiresAt: new Date(Date.now() - 60_000),
      isUsed: false,
    });

    // used OTP
    const usedOtp = buildOtp({ email, otpCode: '333333' });
    usedOtp.markAsUsed();
    await repo.save(usedOtp);

    const foundActive = await repo.findByEmailAndCode(email, '111111');
    expect(foundActive).not.toBeNull();
    expect(foundActive?.attributes.otpCode).toBe('111111');

    const shouldBeNullExpired = await repo.findByEmailAndCode(email, '222222');
    expect(shouldBeNullExpired).toBeNull();

    const shouldBeNullUsed = await repo.findByEmailAndCode(email, '333333');
    expect(shouldBeNullUsed).toBeNull();
  });

  it('findActiveOtpsByEmail returns only active OTPs', async () => {
    const email = `filter-${new UUID().attributes.value}@example.com`;
    const active1 = buildOtp({ email, otpCode: '444444' });
    const active2 = buildOtp({ email, otpCode: '555555' });
    await repo.save(active1);
    await repo.save(active2);
    // expired
    await insertRawOtp({
      email,
      otpCode: '666666',
      expiresAt: new Date(Date.now() - 5_000),
      isUsed: false,
    });
    // used
    const used = buildOtp({ email, otpCode: '777777' });
    used.markAsUsed();
    await repo.save(used);

    const actives = await repo.findActiveOtpsByEmail(email);
    const codes = actives.map(o => o.attributes.otpCode);
    expect(codes).toContain('444444');
    expect(codes).toContain('555555');
    expect(codes).not.toContain('666666');
    expect(codes).not.toContain('777777');
  });

  it('deleteById removes an OTP', async () => {
    const otp = await repo.save(buildOtp());
    const before = await repo.findById(otp.id);
    expect(before).not.toBeNull();

    await repo.deleteById(otp.id);
    const after = await repo.findById(otp.id);
    expect(after).toBeNull();
  });

  it('consumeByEmailAndCode marks OTP as used atomically', async () => {
    const email = `consume-${new UUID().attributes.value}@example.com`;
    await repo.save(buildOtp({ email, otpCode: '888888' }));

    const firstConsume = await repo.consumeByEmailAndCode(email, '888888');
    expect(firstConsume).toBe(true);

    const secondConsume = await repo.consumeByEmailAndCode(email, '888888');
    expect(secondConsume).toBe(false); // already used

    const lookup = await repo.findByEmailAndCode(email, '888888');
    expect(lookup).toBeNull();
  });

  it('consumeByEmailAndCode returns false for expired OTP', async () => {
    const email = `expired-${new UUID().attributes.value}@example.com`;
    await insertRawOtp({
      email,
      otpCode: '999999',
      expiresAt: new Date(Date.now() - 10_000),
      isUsed: false,
    });

    const consumed = await repo.consumeByEmailAndCode(email, '999999');
    expect(consumed).toBe(false);
  });
});
