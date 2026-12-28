const SUPABASE_URL = "https://tdbebdccjdowfelsqxxb.supabase.co";

const SUPABASE_PUBLIC_KEY = "sb_publishable_OSKv5Jiw1w0aicc_WqBg1w_GrX6JYl7";

const supabaseClient = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_PUBLIC_KEY
);
