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
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password required' });
    }

    // Sign up with email confirmation disabled
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${req.headers.origin || 'http://localhost:3000'}/dashboard.html`,
      }
    });

    if (error) throw error;

    // Check if email confirmation is required
    if (!data.session && data.user && !data.user.confirmed_at) {
      return res.status(201).json({ 
        message: 'Signup successful! Please check your email to confirm your account before logging in.',
        requiresConfirmation: true,
        user: data.user 
      });
    }

    // Return session directly from signup (auto-confirmed)
    if (data.session) {
      return res.status(201).json({ 
        session: data.session,
        user: data.user 
      });
    }

    // Fallback: try to login if signup succeeded but no session
    const { data: sessionData, error: signInError } = await supabase.auth.signInWithPassword({
      email,
      password
    });

    if (signInError) {
      // If login fails after signup, user needs to confirm email
      return res.status(201).json({ 
        message: 'Account created! Please check your email to confirm your account before logging in.',
        requiresConfirmation: true
      });
    }

    return res.status(201).json({ 
      session: sessionData.session,
      user: sessionData.user 
    });
  } catch (error) {
    console.error('Signup error:', error);
    return res.status(400).json({ error: error.message });
  }
}
