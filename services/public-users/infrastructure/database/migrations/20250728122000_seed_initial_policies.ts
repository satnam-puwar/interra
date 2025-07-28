import type { Kysely } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await db.insertInto('public_users.policies').values([
    {
      type: 'terms_and_conditions',
      version: 1,
      language: 'en',
      title: 'Terms and Conditions',
      content: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><title>Terms and Conditions</title></head>
<body>
<h1>Terms and Conditions</h1>
<p>Welcome to our platform. By accessing or using our services, you agree to be bound by these Terms and Conditions. Please read them carefully.</p>
<ul>
  <li>You must use the service in compliance with all applicable laws and regulations.</li>
  <li>Your use of the service is at your own risk. We provide the service "as is" without warranties of any kind.</li>
  <li>We reserve the right to update these terms at any time. Continued use of the service constitutes acceptance of the new terms.</li>
</ul>
<p>If you do not agree to these terms, please do not use our services.</p>
</body>
</html>`
    },
    {
      type: 'acceptable_use_policy',
      version: 1,
      language: 'en',
      title: 'Acceptable Use Policy',
      content: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><title>Acceptable Use Policy</title></head>
<body>
<h1>Acceptable Use Policy</h1>
<p>This Acceptable Use Policy outlines prohibited activities when using our platform:</p>
<ul>
  <li>No illegal, harmful, or fraudulent activities.</li>
  <li>No harassment, abuse, or threats to others.</li>
  <li>No unauthorized access or attempts to disrupt the service.</li>
  <li>No distribution of malware or malicious content.</li>
</ul>
<p>Violations may result in suspension or termination of your account.</p>
</body>
</html>`
    }
  ]).execute();
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.deleteFrom('public_users.policies')
    .where('type', 'in', ['terms_and_conditions', 'acceptable_use_policy'])
    .execute();
}
