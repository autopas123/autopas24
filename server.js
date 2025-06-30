require('dotenv').config();
const express = require('express');
const { createClient } = require('@supabase/supabase-js');

const app = express();
app.use(express.json());

// Initialize Supabase
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_KEY,
  {
    auth: {
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: true
    }
  }
);

// Password strength checker
const checkPasswordStrength = (password) => {
  const requirements = {
    length: password.length >= 8,
    upper: /[A-Z]/.test(password),
    lower: /[a-z]/.test(password),
    number: /[0-9]/.test(password),
    special: /[^A-Za-z0-9]/.test(password)
  };
  
  const score = Object.values(requirements).filter(Boolean).length;
  return { score, requirements };
};

// OAuth Redirect Handler
app.get('/auth/redirect', async (req, res) => {
  const { code } = req.query;
  if (!code) return res.status(400).send('Authorization code missing');

  try {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) throw error;

    res.redirect(`/dashboard?access_token=${data.session.access_token}`);
  } catch (error) {
    res.status(500).send(`Authentication failed: ${error.message}`);
  }
});

// Auth endpoints
app.post('/api/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;

    res.json({
      access_token: data.session.access_token,
      user: data.user
    });
  } catch (error) {
    res.status(401).json({ error: error.message });
  }
});

app.post('/api/signup', async (req, res) => {
  try {
    const { email, password } = req.body;
    const strength = checkPasswordStrength(password);
    
    if (strength.score < 3) {
      return res.status(400).json({ 
        error: 'Password too weak',
        strength 
      });
    }

    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) throw error;

    res.json({ user: data.user });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.post('/api/forgot-password', async (req, res) => {
  try {
    const { email } = req.body;
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${process.env.VERCEL_URL}/reset-password`
    });
    if (error) throw error;

    res.json({ message: 'Password reset email sent' });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.post('/api/reset-password', async (req, res) => {
  try {
    const { token, new_password } = req.body;
    const { data: sessionData, error: sessionError } = await supabase.auth.setSession({
      access_token: token,
      refresh_token: ''
    });
    if (sessionError) throw sessionError;

    const { data, error } = await supabase.auth.updateUser({
      password: new_password
    });
    if (error) throw error;

    res.json({ message: 'Password updated successfully' });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// OAuth URLs
app.get('/auth/google', (req, res) => {
  const url = supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${process.env.VERCEL_URL}/auth/redirect`
    }
  });
  res.redirect(url.url);
});

app.get('/auth/github', (req, res) => {
  const url = supabase.auth.signInWithOAuth({
    provider: 'github',
    options: {
      redirectTo: `${process.env.VERCEL_URL}/auth/redirect`
    }
  });
  res.redirect(url.url);
});

// Serve static files
app.use(express.static('public'));

// Handle all other routes
app.get('*', (req, res) => {
  res.sendFile(__dirname + '/public/index.html');
});

module.exports = app;
