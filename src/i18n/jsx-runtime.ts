import * as runtime from 'react/jsx-runtime';
import { getLang, t } from './index';

/**
 * React's JSX runtime with one addition: when the interface is Arabic, the literal text, title, placeholder and
 * aria-label of every HTML element pass through the dictionary. Mark text that belongs to the user with translate="no".
 */
type Props = Record<string, unknown>;
const TEXT_PROPS = ['title', 'placeholder', 'aria-label'];

export function translateProps(type: unknown, props: Props): Props {
  if (getLang() === 'en' || typeof type !== 'string' || !props || props.translate === 'no' || 'data-raw' in props) return props;
  const out = { ...props };
  for (const p of TEXT_PROPS) if (typeof out[p] === 'string') out[p] = t(out[p] as string);
  if (typeof out.children === 'string') out.children = t(out.children);
  else if (Array.isArray(out.children)) out.children = out.children.map((c) => (typeof c === 'string' ? t(c) : c));
  return out;
}

type Make = (type: never, props: never, key?: never) => React.ReactElement;
const wrap = (make: Make) => (type: unknown, props: Props, key?: unknown) => make(type as never, translateProps(type, props) as never, key as never);

export const Fragment = runtime.Fragment;
export const jsx = wrap(runtime.jsx as unknown as Make);
export const jsxs = wrap(runtime.jsxs as unknown as Make);
