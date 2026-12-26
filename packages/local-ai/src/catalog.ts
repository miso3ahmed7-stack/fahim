import { readFileSync } from 'node:fs';
import { z } from 'zod';

const RemoteFile = z.object({ url: z.url(), size: z.number(), sha256: z.string().length(64), name: z.string().regex(/^[\w.-]+$/) });
export type RemoteFile = z.infer<typeof RemoteFile>;
const Catalog = z.object({
  /** llama.cpp, which runs the model. Archives, unpacked into one folder. `gpu` needs an NVIDIA card. */
  engine: z.object({ version: z.string(), gpu: z.array(RemoteFile), cpu: z.array(RemoteFile) }),
  model: z.object({ id: z.string(), name: z.string(), weights: RemoteFile, vision: RemoteFile }),
});
export type Catalog = z.infer<typeof Catalog>;

const LLAMA = 'https://github.com/ggml-org/llama.cpp/releases/download/b13718/';
const GEMMA = 'https://huggingface.co/unsloth/gemma-4-26B-A4B-it-qat-GGUF/resolve/7b92b5b28818151e8669af2e45e88d6086f490dd/';

/** Exact versions with their fingerprints, so every computer runs the same files that were tested. */
const FAHIM: Catalog = {
  engine: {
    version: 'b13718',
    gpu: [
      { url: `${LLAMA}llama-b13718-bin-win-cuda-12.4-x64.zip`, name: 'llama-cuda.zip', size: 392403381, sha256: 'bef620e2868ccc8826c800d74545df261291cd049a501afc9ce07708d61ca49e' },
      { url: `${LLAMA}cudart-llama-bin-win-cuda-12.4-x64.zip`, name: 'cuda-runtime.zip', size: 391443627, sha256: '8c79a9b226de4b3cacfd1f83d24f962d0773be79f1e7b75c6af4ded7e32ae1d6' },
    ],
    cpu: [{ url: `${LLAMA}llama-b13718-bin-win-cpu-x64.zip`, name: 'llama-cpu.zip', size: 27791604, sha256: 'ca89c205048e38ec40f2408b8b9d1b5092db20c12e1ad4c71596c2c6f96a5c78' }],
  },
  model: {
    id: 'gemma-4-26b-a4b-qat-q4',
    name: 'Gemma 4 26B',
    weights: { url: `${GEMMA}gemma-4-26B-A4B-it-qat-UD-Q4_K_XL.gguf`, name: 'model.gguf', size: 14249047104, sha256: 'a7c5bc715f5ff8e99a3e8901ce7d2b42b402c669bf24f7c5250747633d0f5891' },
    vision: { url: `${GEMMA}mmproj-BF16.gguf`, name: 'vision.gguf', size: 1194828256, sha256: '7b06953ccdbe8cf363f47841a7afaacd2b1c2ff9a8d6b426fdec7521a6878744' },
  },
};
/** Another catalog, such as a small model for the build's own tests, can be named by a file. */
export const loadCatalog = (file = process.env.FAHIM_AI_CATALOG): Catalog => (file ? Catalog.parse(JSON.parse(readFileSync(file, 'utf8'))) : FAHIM);
