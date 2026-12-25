import { z } from 'zod';

// By default zod builds code from text to run faster, which the page's security rules refuse.
z.config({ jitless: true });
