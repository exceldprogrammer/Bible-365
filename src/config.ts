// Both values are public: the database only lets signed-in people reach their own rows.
export const SUPABASE_URL: string = import.meta.env.VITE_SUPABASE_URL ?? 'https://pfnvbfnqvhrlhiakgshh.supabase.co';
export const SUPABASE_KEY: string = import.meta.env.VITE_SUPABASE_KEY ?? 'sb_publishable_xcWo7c4cMR0bnaSMLySH_w_W76wzZ64';
// Turn on once Supabase can email everybody (Authentication > SMTP settings). Until then a reset email reaches only the project's own team.
export const RESET_BY_EMAIL: boolean = import.meta.env.VITE_RESET_BY_EMAIL === 'true';
