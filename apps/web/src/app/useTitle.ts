import { useEffect } from 'react';

/** Names the browser tab after the screen. */
export const useTitle = (title: string) => useEffect(() => void (document.title = `${title} | فاهم`), [title]);
