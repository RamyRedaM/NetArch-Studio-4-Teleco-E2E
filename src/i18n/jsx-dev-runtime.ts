import * as runtime from 'react/jsx-dev-runtime';
import { translateProps } from './jsx-runtime';

export const Fragment = runtime.Fragment;
export const jsxDEV = (type: unknown, props: Record<string, unknown>, ...rest: unknown[]) =>
  (runtime.jsxDEV as unknown as (...a: unknown[]) => unknown)(type, translateProps(type, props), ...rest);
