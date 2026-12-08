import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  },
});

export interface SiteConfig {
  notice: string;
  lead: string;
  near: { t: string; p: string }[];
  priest: string;
  assistant: string;
  amavasya: { date: string; time: string; note: string };
  pujaLabel: string;
  pujaAt: string;
  email: string;
  phone: string;
  address: string;
  mapUrl: string;
  social: {
    facebook: string;
    youtube: string;
    instagram: string;
    whatsapp: string;
    telegram: string;
    x: string;
  };
  videos: { title: string; url: string }[];
  about: string;
  templeHours: { open: string; close: string; note: string };
}

export interface GalleryItem {
  id: string;
  title: string;
  data: string;
  created_at: number;
}

export interface FeedbackEntry {
  id: string;
  name: string;
  contact: string;
  rating: number;
  message: string;
  created_at: number;
}
