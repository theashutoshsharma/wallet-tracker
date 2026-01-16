import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_ANON_KEY
);

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { email, password, provider } = req.body;

    if (provider === 'google') {
      // Google OAuth - redirect to dashboard after auth
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${req.headers.origin || 'http://localhost:3000'}/dashboard.html`
        }
      });

      if (error) throw error;
      return res.status(200).json({ url: data.url });
    } else {
      // Email/Password login
      if (!email || !password) {
        return res.status(400).json({ error: 'Email and password required' });
      }

      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password
      });

      if (error) throw error;

      return res.status(200).json({ 
        session: data.session,
        user: data.user 
      });
    }
  } catch (error) {
    console.error('Login error:', error);
    return res.status(400).json({ error: error.message });
  }
}
