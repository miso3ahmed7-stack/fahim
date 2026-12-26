import { execFile } from 'node:child_process';
import { statfs } from 'node:fs/promises';
import { totalmem } from 'node:os';
import path from 'node:path';

export interface Gpu { name: string; vramGb: number; /** False when the driver is older than the CUDA 12 files need. */ driverOk: boolean }
export interface Computer { gpu: Gpu | null; ramGb: number; freeBytes: number }

export const output = (program: string, args: string[]) =>
  new Promise<string | null>((resolve) => execFile(program, args, { windowsHide: true, timeout: 20_000 }, (error, stdout) => resolve(error ? null : stdout)));

/** Reads one line of nvidia-smi, such as "NVIDIA GeForce RTX 2060, 12288, 572.16". With two cards, the larger one is used. */
export function readGpu(text: string): Gpu | null {
  const cards = text.trim().split(/\r?\n/).map((line) => line.split(',').map((x) => x.trim())).filter((c) => c.length === 3 && Number(c[1]) > 0);
  const [best] = cards.sort((a, b) => Number(b[1]) - Number(a[1]));
  return best ? { name: best[0] ?? '', vramGb: Math.round(Number(best[1]) / 1024), driverOk: Number.parseInt(best[2] ?? '') >= 528 } : null;
}
export async function lookAtComputer(folder: string): Promise<Computer> {
  const smi = process.platform === 'win32' ? path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'nvidia-smi.exe') : 'nvidia-smi';
  const [cards, disk] = await Promise.all([output(smi, ['--query-gpu=name,memory.total,driver_version', '--format=csv,noheader,nounits']), statfs(folder)]);
  return { gpu: cards ? readGpu(cards) : null, ramGb: Math.round(totalmem() / 2 ** 30), freeBytes: disk.bavail * disk.bsize };
}
