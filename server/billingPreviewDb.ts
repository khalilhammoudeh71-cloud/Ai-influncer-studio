// Billing previews must never inherit the shared Vercel DATABASE_URL.
export function billingPreviewDb(env: NodeJS.ProcessEnv) {
  const dedicated = env.VERCEL_GIT_COMMIT_REF === 'codex/billing-sandbox';
  if (env.VERCEL_ENV !== 'preview') {
    if (dedicated && env.VERCEL_ENV === 'production') throw Error('Sandbox branch cannot run in production');
    return null;
  }
  if (!dedicated && env.STUDIO_CREDITS_V2 !== 'true' && !env.STUDIO_TEST_DATABASE_URL) return null;
  const ref = env.STUDIO_TEST_PROJECT_REF || '';
  const fail = () => { throw Error('Isolated billing preview configuration required'); };
  if (!dedicated || !/^[a-z]{20}$/.test(ref) || ref === 'rccpmlxvhklmcdktwsbs' ||
      env.DATABASE_URL?.includes(ref) || env.STUDIO_LIVE_CHECKOUT === 'true' ||
      (env.STRIPE_SECRET_KEY && !env.STRIPE_SECRET_KEY.startsWith('sk_test_'))) return fail();
  const auth = 'https://' + ref + '.supabase.co';
  if (env.VITE_SUPABASE_URL !== auth || (env.SUPABASE_URL && env.SUPABASE_URL !== auth)) return fail();
  let url: URL;
  try { url = new URL(env.STUDIO_TEST_DATABASE_URL || ''); } catch { return fail(); }
  if (!['postgresql:', 'postgres:'].includes(url.protocol) || !url.password ||
      !/^aws-\d+-[a-z0-9-]+\.pooler\.supabase\.com$/.test(url.hostname) ||
      url.username !== 'postgres.' + ref || url.port !== '6543' || url.pathname !== '/postgres' ||
      url.search || url.hash) return fail();
  const ca = env.STUDIO_TEST_DATABASE_CA?.replace(/\\n/g, '\n').trim();
  return {connectionString:url.href, ssl:{rejectUnauthorized:true, ...(ca ? {ca} : {})}, max:2, connectionTimeoutMillis:8000, idleTimeoutMillis:5000};
}

// Hosted Supabase poolers speak PostgreSQL over TLS, not the Neon websocket protocol.
export function productionWalletDb(env: NodeJS.ProcessEnv) {
  if(env.VERCEL_ENV!=='production'||!env.STUDIO_DATABASE_CA)return null;
  const url=new URL(env.DATABASE_URL||'');
  const ref=new URL(env.VITE_SUPABASE_URL||'').hostname.split('.')[0];
  if(!/^postgres(ql)?:$/.test(url.protocol)||!url.password||
    !/^aws-\d+-[a-z0-9-]+\.pooler\.supabase\.com$/.test(url.hostname)||
    !/^[a-z]{20}$/.test(ref)||url.username!=='postgres.'+ref||url.pathname!=='/postgres'||
    !['5432','6543'].includes(url.port))throw Error('Production wallet database mismatch');
  url.search='';
  // Serverless instances must release the shared backend between transactions.
  url.port="6543";
  return {connectionString:url.href,ssl:{rejectUnauthorized:true,ca:env.STUDIO_DATABASE_CA.replace(/\\n/g,'\n').trim()},
    max:2,connectionTimeoutMillis:8000,idleTimeoutMillis:5000};
}
