export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { ensureExtraSchema } = await import('@/lib/schema');
    await ensureExtraSchema();
  }
}
