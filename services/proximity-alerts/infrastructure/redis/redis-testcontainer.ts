/* v8 ignore start */
import { GenericContainer, type StartedTestContainer } from 'testcontainers';

export interface StartedRedisContainer {
  container: StartedTestContainer;
  url: string;
  flushAll: () => Promise<void>;
}

export async function startRedisContainer(): Promise<StartedRedisContainer> {
  const container = await new GenericContainer('redis:7-alpine')
    .withExposedPorts(6379)
    .withCommand(['redis-server', '--appendonly', 'no'])
    .start();

  const host = container.getHost();
  const port = container.getMappedPort(6379);
  const url = `redis://${host}:${port}`;

  const flushAll = async (): Promise<void> => {
    const { exitCode, output } = await container.exec(['redis-cli', 'FLUSHALL']);
    if (exitCode !== 0) {
      throw new Error(`Failed to FLUSHALL redis: ${output}`);
    }
  };

  return { container, url, flushAll };
}

export async function stopRedisContainer(started: StartedRedisContainer): Promise<void> {
  await started.container.stop();
}
/* v8 ignore stop */
