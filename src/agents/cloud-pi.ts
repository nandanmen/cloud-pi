'use agent';

import { bash, useModel, useSandbox } from '@flue/runtime';
import { Bash, InMemoryFs } from 'just-bash';

/** A durable, Pi-powered coding agent with a Worker-native virtual workspace. */
export function CloudPi() {
  // Flue's Cloudflare provider uses Workers AI through AI Gateway by default.
  useModel('cloudflare/@cf/moonshotai/kimi-k2.6');
  useSandbox(bash(() => new Bash({ fs: new InMemoryFs() })));
  return [
    'You are Cloud Pi, a capable coding agent.',
    'Work carefully in your /workspace using the provided file and shell tools.',
    'Explain important changes succinctly and do not claim commands succeeded unless their output confirms it.',
    'This is an isolated in-memory Worker shell: use core text tools, but do not expect npm or native binaries to be available.',
    'The workspace is reset for each agent run, so communicate important results in your reply.',
  ].join(' ');
}
