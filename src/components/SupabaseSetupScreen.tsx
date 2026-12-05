import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { getSupabaseEnvReason } from '../services/supabaseClient';
import { FolioLogo } from './FolioLogo';

const ENV_SNIPPET = `VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-anon-public-key`;

const ADMIN_SQL_SNIPPET = `update public.profiles set role = 'admin' where email = 'you@company.com';`;

export function SupabaseSetupScreen() {
  const [copiedBlock, setCopiedBlock] = useState<'env' | 'sql' | null>(null);
  const envReason = getSupabaseEnvReason();

  const copyText = async (text: string, block: 'env' | 'sql') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedBlock(block);
      window.setTimeout(() => {
        setCopiedBlock((current) => (current === block ? null : current));
      }, 2000);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  };

  return (
    <div className="flex min-h-screen w-full flex-col bg-[#FAF9F5] text-[#1F241D] lg:flex-row">
      {/* Deep Olive Architectural Sidebar Column */}
      <aside className="flex flex-col justify-between border-b border-[#262C20] bg-[#343C2C] px-8 py-10 text-[#FAF9F5] lg:w-[380px] lg:shrink-0 lg:border-r lg:border-b-0 lg:px-10 lg:py-12">
        <div>
          <div className="flex items-center gap-2.5">
            <FolioLogo size={32} />
            <span className="font-[var(--font-display)] text-lg font-semibold tracking-tight text-[#FAF9F5]">
              Folio
            </span>
          </div>
          <h1 className="mt-8 text-2xl font-semibold leading-snug tracking-tight text-[#FAF9F5] [text-wrap:balance]">
            Connect Supabase to launch your team workspace
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#C7CEBD]">
            Folio runs on open-source PostgreSQL, Email/Password Auth, Storage,
            and Realtime sync. Configure your Supabase project credentials to
            enable multi-user access.
          </p>
        </div>

        <div className="mt-10 space-y-3 border-t border-[#46503B] pt-6 text-xs text-[#A9B29B]">
          <p className="font-medium text-[#E5E7DF]">Included in supabase/schema.sql</p>
          <p>
            Tables for team profiles, clients, and full-text indexed documents,
            Row Level Security policies, admin-gated client deletion, the{' '}
            <span className="font-mono text-[#F5E9D5]">doc-images</span> bucket,
            and Realtime channels.
          </p>
        </div>
      </aside>

      {/* Main Setup Guide */}
      <main className="flex flex-1 items-center justify-center px-6 py-10 sm:px-10 lg:px-16">
        <div className="w-full max-w-2xl">
          <div className="rounded-md border border-[#E2E0D6] border-t-2 border-t-[#C65C3B] bg-white">
            <div className="border-b border-[#E2E0D6] bg-[#FAF9F5]/70 px-6 py-4 sm:px-8">
              <h2 className="text-base font-semibold tracking-tight text-[#1F241D]">
                Environment Configuration Required
              </h2>
              {envReason === 'swapped' ? (
                <p
                  role="alert"
                  className="mt-2 rounded border border-[#C65C3B]/45 bg-[#F5E9D5] px-3 py-2 text-xs leading-6 text-[#8E3B21]"
                >
                  <code className="font-mono font-semibold">VITE_SUPABASE_URL</code>{' '}
                  and{' '}
                  <code className="font-mono font-semibold">
                    VITE_SUPABASE_ANON_KEY
                  </code>{' '}
                  appear to be swapped. Set{' '}
                  <code className="font-mono">VITE_SUPABASE_URL</code> to your{' '}
                  <code className="font-mono">https://...supabase.co</code>{' '}
                  Project URL and{' '}
                  <code className="font-mono">VITE_SUPABASE_ANON_KEY</code> to
                  your public anon/publishable key, then redeploy.
                </p>
              ) : envReason === 'invalid_url' ? (
                <p
                  role="alert"
                  className="mt-2 rounded border border-[#C65C3B]/45 bg-[#F5E9D5] px-3 py-2 text-xs leading-6 text-[#8E3B21]"
                >
                  <code className="font-mono font-semibold">VITE_SUPABASE_URL</code>{' '}
                  is not a valid <code className="font-mono">https://</code> URL.
                  Check your Project URL in Supabase Settings &rarr; API and
                  redeploy.
                </p>
              ) : (
                <p className="mt-1.5 text-xs leading-6 text-[#565E50]">
                  Missing{' '}
                  <code className="rounded-xs bg-[#F5E9D5] px-1.5 py-0.5 font-mono text-[11px] text-[#343C2C]">
                    VITE_SUPABASE_URL
                  </code>{' '}
                  or{' '}
                  <code className="rounded-xs bg-[#F5E9D5] px-1.5 py-0.5 font-mono text-[11px] text-[#343C2C]">
                    VITE_SUPABASE_ANON_KEY
                  </code>{' '}
                  in your environment.
                </p>
              )}
            </div>

            <ol className="divide-y divide-[#E2E0D6]">
              <li className="px-6 py-5 sm:px-8">
                <h3 className="text-sm font-semibold text-[#1F241D]">
                  <span className="mr-2 font-mono text-xs text-[#C65C3B]">01</span>
                  Create a Supabase project
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#565E50]">
                  Provision a hosted Supabase project or self-hosted open-source
                  instance, then open Project Settings &rarr; API to copy your
                  Project URL and public anon key.
                </p>
              </li>

              <li className="px-6 py-5 sm:px-8">
                <h3 className="text-sm font-semibold text-[#1F241D]">
                  <span className="mr-2 font-mono text-xs text-[#C65C3B]">02</span>
                  Run the database schema
                </h3>
                <p className="mt-1 text-xs leading-6 text-[#565E50]">
                  Open the Supabase SQL Editor and execute{' '}
                  <code className="rounded-xs bg-[#F5E9D5] px-1.5 py-0.5 font-mono text-[11px] text-[#343C2C]">
                    supabase/schema.sql
                  </code>{' '}
                  from this repository to create all tables, GIN full-text
                  search indexes, RLS policies, Realtime publications, and the{' '}
                  <code className="rounded-xs bg-[#F5E9D5] px-1.5 py-0.5 font-mono text-[11px] text-[#343C2C]">
                    doc-images
                  </code>{' '}
                  storage bucket.
                </p>
              </li>

              <li className="px-6 py-5 sm:px-8">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-sm font-semibold text-[#1F241D]">
                    <span className="mr-2 font-mono text-xs text-[#C65C3B]">03</span>
                    Add your environment variables
                  </h3>
                  <button
                    type="button"
                    onClick={() => void copyText(ENV_SNIPPET, 'env')}
                    className="inline-flex items-center gap-1.5 rounded border border-[#D5D2C6] bg-[#FAF9F5] px-2.5 py-1 text-xs font-medium text-[#343C2C] hover:border-[#5D6B42] hover:bg-[#F5E9D5] transition-colors duration-150 whitespace-nowrap cursor-pointer"
                  >
                    {copiedBlock === 'env' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#5D6B42]" aria-hidden="true" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 text-[#565E50]" aria-hidden="true" />
                        <span>Copy variables</span>
                      </>
                    )}
                  </button>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#565E50]">
                  Set both variables in your Secrets /{' '}
                  <code className="font-mono text-[#343C2C]">.env.local</code>{' '}
                  configuration (matching{' '}
                  <code className="font-mono text-[#343C2C]">.env.example</code>
                  ) and reload the application.
                </p>
                <pre className="mt-3 overflow-x-auto rounded border border-[#E2E0D6] bg-[#FAF9F5] p-3 font-mono text-xs leading-relaxed text-[#1F241D]">
                  <code>{ENV_SNIPPET}</code>
                </pre>
              </li>

              <li className="px-6 py-5 sm:px-8">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-sm font-semibold text-[#1F241D]">
                    <span className="mr-2 font-mono text-xs text-[#C65C3B]">04</span>
                    Promote your first admin account
                  </h3>
                  <button
                    type="button"
                    onClick={() => void copyText(ADMIN_SQL_SNIPPET, 'sql')}
                    className="inline-flex items-center gap-1.5 rounded border border-[#D5D2C6] bg-[#FAF9F5] px-2.5 py-1 text-xs font-medium text-[#343C2C] hover:border-[#5D6B42] hover:bg-[#F5E9D5] transition-colors duration-150 whitespace-nowrap cursor-pointer"
                  >
                    {copiedBlock === 'sql' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#5D6B42]" aria-hidden="true" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 text-[#565E50]" aria-hidden="true" />
                        <span>Copy SQL</span>
                      </>
                    )}
                  </button>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#565E50]">
                  New accounts start with the <code className="font-mono text-[#343C2C]">member</code>{' '}
                  role. After signing up, promote an administrator in SQL Editor
                  to enable permanent client deletion:
                </p>
                <pre className="mt-3 overflow-x-auto rounded border border-[#E2E0D6] bg-[#FAF9F5] p-3 font-mono text-xs leading-relaxed text-[#1F241D]">
                  <code>{ADMIN_SQL_SNIPPET}</code>
                </pre>
              </li>
            </ol>
          </div>
        </div>
      </main>
    </div>
  );
}
