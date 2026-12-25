import { Fragment } from 'react';

const ARABIC = /[\u0600-\u06FF]/;
/** Mixed text reads right to left as soon as it holds Arabic, even if it opens with an English term. */
const directionOf = (text: string) => (ARABIC.test(text) ? 'rtl' : 'ltr');

/** Shows **bold** and ==highlighted== words. Everything else stays plain text, so no HTML can get in. */
export function Rich({ children, className }: { children: string; className?: string }) {
  return (
    <p dir={directionOf(children)} className={className}>
      {children.split(/(\*\*.+?\*\*|==.+?==)/).map((part, i) => {
        if (part.startsWith('**')) return <strong key={i}>{part.slice(2, -2)}</strong>;
        if (part.startsWith('==')) return <mark key={i}>{part.slice(2, -2)}</mark>;
        return <Fragment key={i}>{part}</Fragment>;
      })}
    </p>
  );
}
