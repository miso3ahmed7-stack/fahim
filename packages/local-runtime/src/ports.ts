import net from 'node:net';

const tryPort = (port: number) =>
  new Promise<number | null>((resolve) => {
    const probe = net.createServer().once('error', () => resolve(null));
    probe.listen(port, '127.0.0.1', () => {
      const { port: got } = probe.address() as net.AddressInfo;
      probe.close(() => resolve(got));
    });
  });

/** The wanted port, or any free one when another program has it. */
export const freePort = async (wanted: number) => (await tryPort(wanted)) ?? (await tryPort(0)) ?? wanted;
