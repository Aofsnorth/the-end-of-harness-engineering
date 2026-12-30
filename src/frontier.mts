import { disabledProviders, type Provider } from './bridge.mts';

export function frontier(name: string): Provider {
  if (!disabledProviders.includes(name)) throw Error('Unknown provider');
  // An offline capability boundary. No SDK, pricing data or credentials are loaded.
  return async (_prompt, _useTools, _left, signal) => {
    signal.throwIfAborted();
    throw Error('External provider disabled: ' + name);
  };
}
