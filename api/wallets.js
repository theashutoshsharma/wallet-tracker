import { createClient } from '@supabase/supabase-js';

// Helper to get user from auth token and create authenticated client
async function getAuthenticatedSupabase(authHeader) {
  if (!authHeader) return null;
  
  const token = authHeader.replace('Bearer ', '');
  
  // Create Supabase client with user's access token
  const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_ANON_KEY,
    {
      global: {
        headers: {
          Authorization: `Bearer ${token}`
        }
      }
    }
  );
  
  // Verify user
  const { data: { user }, error } = await supabase.auth.getUser(token);
  
  if (error || !user) return null;
  
  return { supabase, user };
}

export default async function handler(req, res) {
  // Enable CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, PATCH, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  try {
    // Authenticate user and get client
    const auth = await getAuthenticatedSupabase(req.headers.authorization);
    if (!auth) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    
    const { supabase, user } = auth;

    // GET - Fetch all wallets for the authenticated user
    if (req.method === 'GET') {
      const { chain } = req.query;
      
      let query = supabase
        .from('Wallets')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: true });
      
      if (chain) {
        query = query.eq('chain', chain);
      }
      
      const { data, error } = await query;
      
      if (error) throw error;
      
      return res.status(200).json({ wallets: data });
    }

    // POST - Add new wallet
    if (req.method === 'POST') {
      const { address, chain } = req.body;
      
      if (!address || !chain) {
        return res.status(400).json({ error: 'Address and chain are required' });
      }

      // Check wallet limit (250)
      const { count, error: countError } = await supabase
        .from('Wallets')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', user.id);

      if (countError) throw countError;

      if (count >= 250) {
        return res.status(400).json({ 
          error: 'Wallet limit reached',
          message: 'You have reached the maximum limit of 250 wallets. Please delete some old wallets before adding new ones.'
        });
      }

      // Check if wallet already exists for this user
      const { data: existing } = await supabase
        .from('Wallets')
        .select('*')
        .eq('address', address)
        .eq('chain', chain)
        .eq('user_id', user.id)
        .single();

      if (existing) {
        return res.status(400).json({ error: 'Wallet already exists' });
      }

      const { data, error } = await supabase
        .from('Wallets')
        .insert([{ address, chain, counter: 0, user_id: user.id }])
        .select();

      if (error) throw error;

      return res.status(201).json({ wallet: data[0] });
    }

    // PATCH - Update counter
    if (req.method === 'PATCH') {
      const { id } = req.query;
      
      if (!id) {
        return res.status(400).json({ error: 'Wallet ID is required' });
      }

      // Verify wallet belongs to user
      const { data: wallet, error: fetchError } = await supabase
        .from('Wallets')
        .select('counter, user_id')
        .eq('id', id)
        .single();

      if (fetchError) throw fetchError;

      if (wallet.user_id !== user.id) {
        return res.status(403).json({ error: 'Forbidden' });
      }

      const newCounter = (wallet.counter || 0) + 1;

      const { data, error } = await supabase
        .from('Wallets')
        .update({ counter: newCounter })
        .eq('id', id)
        .eq('user_id', user.id)
        .select();

      if (error) throw error;

      return res.status(200).json({ wallet: data[0] });
    }

    // DELETE - Remove wallet
    if (req.method === 'DELETE') {
      const { id } = req.query;
      
      if (!id) {
        return res.status(400).json({ error: 'Wallet ID is required' });
      }

      const { error } = await supabase
        .from('Wallets')
        .delete()
        .eq('id', id)
        .eq('user_id', user.id);

      if (error) throw error;

      return res.status(200).json({ message: 'Wallet deleted successfully' });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (error) {
    console.error('API Error:', error);
    return res.status(500).json({ error: error.message });
  }
}
