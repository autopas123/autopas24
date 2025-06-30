const { createClient } = require('@supabase/supabase-js');
const express = require('express');
require('dotenv').config();

const app = express();
app.use(express.json());

// Initialize Supabase
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_KEY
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

// Serve static files
app.use(express.static('public'));

// Handle all other routes
app.get('*', (req, res) => {
  res.sendFile(__dirname + 'index.html');
});

module.exports = app;
