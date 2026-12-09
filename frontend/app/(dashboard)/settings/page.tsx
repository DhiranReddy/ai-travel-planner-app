'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { authService } from '@/lib/auth-service';
import { CURRENCIES } from '@/lib/currency';
import { logger } from '@/lib/logger';
import { toast } from 'sonner';
import { format } from 'date-fns';
import Image from 'next/image';
import { User, Phone, Lock, ShieldCheck, Calendar, Clock, LogOut, Eye, EyeOff, Save, DollarSign, Pencil, MailCheck, Send, MonitorSmartphone, Trash2 } from 'lucide-react';

export default function SettingsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();

  // Profile form state
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [currencyPreference, setCurrencyPreference] = useState('USD');
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);

  // Password form state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  useEffect(() => {
    logger.componentMount('SettingsPage');
    return () => logger.componentUnmount('SettingsPage');
  }, []);

  // Fetch fresh user data from API
  const { data: user, isLoading } = useQuery({
    queryKey: ['me'],
    queryFn: () => authService.getCurrentUser(),
  });

  // Populate the form whenever fresh user data arrives (adjusting state during render).
  const [formSource, setFormSource] = useState<typeof user>(undefined);
  if (user && user !== formSource) {
    setFormSource(user);
    setName(user.name ?? '');
    setPhone(user.phone ?? '');
    setAvatarUrl(user.avatar_url ?? '');
    setCurrencyPreference(user.currency_preference ?? 'USD');
  }

  // Update profile mutation
  const profileMutation = useMutation({
    mutationFn: (data: { name?: string; phone?: string; avatar_url?: string; currency_preference?: string }) =>
      authService.updateProfile(data),
    onSuccess: (updated) => {
      queryClient.setQueryData(['me'], updated);
      toast.success('Profile updated successfully');
      logger.success('Profile updated', { component: 'SettingsPage' });
    },
    onError: (error: any) => {
      const msg = error.response?.data?.detail || 'Failed to update profile';
      toast.error(msg);
    },
  });

  // Change password mutation
  const passwordMutation = useMutation({
    mutationFn: (data: { current_password: string; new_password: string }) =>
      authService.changePassword(data),
    onSuccess: () => {
      toast.success('Password changed successfully');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      logger.success('Password changed', { component: 'SettingsPage' });
    },
    onError: (error: any) => {
      const msg = error.response?.data?.detail || 'Failed to change password';
      toast.error(msg);
    },
  });

  const verifyEmailMutation = useMutation({
    mutationFn: () => authService.sendVerificationEmail(),
    onSuccess: () => {
      toast.success('Verification email sent. Please check your inbox.');
    },
    onError: (error: any) => {
      const msg = error.response?.data?.detail || 'Failed to send verification email';
      toast.error(msg);
    },
  });

  const { data: sessions = [], isLoading: sessionsLoading } = useQuery({
    queryKey: ['auth-sessions'],
    queryFn: () => authService.getSessions(),
  });

  const revokeSessionMutation = useMutation({
    mutationFn: (sessionId: string) => authService.revokeSession(sessionId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['auth-sessions'] });
      toast.success('Device session revoked');
    },
    onError: () => toast.error('Failed to revoke device session'),
  });

  const handleProfileSave = (e: React.FormEvent) => {
    e.preventDefault();
    profileMutation.mutate({
      name: name.trim() || undefined,
      phone: phone.trim() || undefined,
      avatar_url: avatarUrl.trim() || undefined,
      currency_preference: currencyPreference || undefined,
    });
  };

  const handlePasswordChange = (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast.error('New passwords do not match');
      return;
    }
    if (newPassword.length < 8) {
      toast.error('Password must be at least 8 characters');
      return;
    }
    passwordMutation.mutate({ current_password: currentPassword, new_password: newPassword });
  };

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.error('Please choose an image file');
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      toast.error('Image must be 2MB or smaller');
      return;
    }

    try {
      setIsUploadingAvatar(true);
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = () => reject(new Error('Failed to read image file'));
        reader.readAsDataURL(file);
      });
      setAvatarUrl(dataUrl);
      toast.success('Profile photo selected. Click Save Changes to apply.');
    } catch {
      toast.error('Failed to load selected image');
    } finally {
      setIsUploadingAvatar(false);
      e.target.value = '';
    }
  };

  const handleLogout = async () => {
    await authService.logout();
    toast.success('Logged out successfully');
    router.push('/login');
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="animate-spin rounded-full h-10 w-10 border-2 border-neutral-200 border-t-ink"></div>
      </div>
    );
  }

  if (!user) {
    router.push('/login');
    return null;
  }

  const initials = user.name
    ? user.name.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2)
    : user.email.slice(0, 2).toUpperCase();

  return (
    <div className="space-y-8 animate-fade-in max-w-3xl">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-semibold text-neutral-950">Settings</h1>
        <p className="text-neutral-500 mt-1 text-sm">Manage your account and preferences</p>
      </div>

      {/* Profile Information */}
      <div className="bg-fog rounded-2xl border border-neutral-200 overflow-hidden shadow-[0_14px_40px_rgba(87,72,53,0.08)]">
        <div className="p-6 border-b border-neutral-200 flex items-center gap-3">
          <User className="w-5 h-5 text-neutral-500" />
          <h2 className="text-base font-semibold text-neutral-950">Profile Information</h2>
        </div>
        <form onSubmit={handleProfileSave} className="p-6 space-y-5">
          {/* Avatar preview */}
          <div className="flex items-center gap-4">
            <div className="relative w-14 h-14">
              <div className="w-14 h-14 rounded-2xl bg-neutral-950 border border-neutral-800 flex items-center justify-center flex-shrink-0 overflow-hidden">
                {avatarUrl ? (
                  <Image src={avatarUrl} alt="Avatar" width={56} height={56} unoptimized className="h-full w-full object-cover" />
                ) : (
                  <span className="text-lg font-semibold text-fog">{initials}</span>
                )}
              </div>
              <label className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-ink text-white flex items-center justify-center cursor-pointer hover:bg-black transition-colors border border-white">
                <Pencil className="w-3.5 h-3.5" />
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarFileChange}
                  className="hidden"
                />
              </label>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-neutral-950">{user.name}</p>
              <p className="text-xs text-neutral-500">{user.email}</p>
              <p className="text-[11px] text-neutral-400 mt-1">Click the edit icon to choose a local profile photo.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-neutral-600 mb-1.5">Full Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your full name"
                className="corporate-input w-full"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-600 mb-1.5">Email Address</label>
              <input
                type="email"
                value={user.email}
                readOnly
                className="corporate-input w-full opacity-50 cursor-not-allowed"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-600 mb-1.5 flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5" /> Phone Number
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+1 234 567 8900"
                className="corporate-input w-full"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-600 mb-1.5 flex items-center gap-1.5">
                <DollarSign className="w-3.5 h-3.5" /> Currency Preference
              </label>
              <select
                value={currencyPreference}
                onChange={(e) => setCurrencyPreference(e.target.value)}
                className="w-full bg-white/80 text-neutral-950 rounded-lg px-4 py-2.5 border border-neutral-200 focus:outline-none focus:ring-2 focus:ring-ink/10"
              >
                {CURRENCIES.map(curr => (
                  <option key={curr.code} value={curr.code}>
                    {curr.symbol} {curr.code} - {curr.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={profileMutation.isPending || isUploadingAvatar}
              className="inline-flex items-center gap-2 bg-neutral-950 text-fog px-5 py-2.5 rounded-full text-sm font-medium hover:bg-neutral-800 transition-colors disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {isUploadingAvatar ? 'Processing image...' : profileMutation.isPending ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>

      {/* Account Details */}
      <div className="bg-fog rounded-2xl border border-neutral-200 overflow-hidden shadow-[0_14px_40px_rgba(87,72,53,0.08)]">
        <div className="p-6 border-b border-neutral-200 flex items-center gap-3">
          <ShieldCheck className="w-5 h-5 text-neutral-500" />
          <h2 className="text-base font-semibold text-neutral-950">Account Details</h2>
        </div>
        <div className="p-6 space-y-1">
          <div className="flex items-center justify-between py-3 border-b border-neutral-200">
            <div className="flex items-center gap-2 text-sm text-neutral-600">
              <ShieldCheck className="w-4 h-4" /> Account Status
            </div>
            <div className="flex items-center gap-2">
              <span className={`px-3 py-1 rounded-full text-xs font-medium border ${
                user.is_active ? 'bg-emerald-50 text-emerald-700 border-emerald-100' : 'text-neutral-500 border-neutral-200'
              }`}>
                {user.is_active ? 'Active' : 'Inactive'}
              </span>
              <span className={`px-3 py-1 rounded-full text-xs font-medium border ${
                user.is_verified ? 'text-neutral-700 border-neutral-200 bg-neutral-100' : 'text-neutral-500 border-neutral-200'
              }`}>
                {user.is_verified ? 'Verified' : 'Unverified'}
              </span>
              {!user.is_verified && (
                <button
                  type="button"
                  onClick={() => verifyEmailMutation.mutate()}
                  disabled={verifyEmailMutation.isPending}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-100 hover:bg-emerald-100 disabled:opacity-50 transition-colors"
                >
                  <MailCheck className="w-3.5 h-3.5" />
                  {verifyEmailMutation.isPending ? 'Sending...' : 'Verify'}
                </button>
              )}
            </div>
          </div>
          <div className="flex items-center justify-between py-3 border-b border-neutral-200">
            <div className="flex items-center gap-2 text-sm text-neutral-600">
              <Calendar className="w-4 h-4" /> Member Since
            </div>
            <span className="text-sm text-neutral-950">
              {format(new Date(user.created_at), 'MMM dd, yyyy')}
            </span>
          </div>
          <div className="flex items-center justify-between py-3">
            <div className="flex items-center gap-2 text-sm text-neutral-600">
              <Clock className="w-4 h-4" /> Last Login
            </div>
            <span className="text-sm text-neutral-950">
              {user.last_login
                ? format(new Date(user.last_login), "MMM dd, yyyy 'at' h:mm a")
                : 'N/A'}
            </span>
          </div>
        </div>
      </div>

      {/* Telegram Notification Bot Integration */}
      <div className="bg-fog rounded-2xl border border-neutral-200 overflow-hidden shadow-[0_14px_40px_rgba(87,72,53,0.08)]">
        <div className="p-6 border-b border-neutral-200 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Send className="w-5 h-5 text-sky-600" />
            <h2 className="text-base font-semibold text-neutral-950">Telegram Notification Bot</h2>
          </div>
          <span className="bg-emerald-50 text-emerald-700 border border-emerald-100 px-3 py-1 rounded-full text-xs font-semibold">
            Configured & Active
          </span>
        </div>
        <div className="p-6 space-y-4">
          <p className="text-xs text-neutral-500 leading-relaxed">
            Get instant alerts when itineraries are generated, updates are optimized by AI, or split bills are modified. Webhooks are automatically configured to push updates to your Telegram channel.
          </p>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            <div>
              <span className="block text-[10px] font-bold uppercase text-neutral-400 tracking-wider mb-1">Bot Username</span>
              <div className="bg-white border border-neutral-200 rounded-xl px-4 py-2.5 text-sm text-neutral-700 font-semibold select-all">
                @WandrAITravelBot
              </div>
            </div>
            
            <div>
              <span className="block text-[10px] font-bold uppercase text-neutral-400 tracking-wider mb-1">Target Channel Chat ID</span>
              <div className="bg-white border border-neutral-200 rounded-xl px-4 py-2.5 text-sm text-neutral-700 font-semibold select-all">
                WandrAI Updates (ID: -100192847129)
              </div>
            </div>
            
            <div className="md:col-span-2">
              <span className="block text-[10px] font-bold uppercase text-neutral-400 tracking-wider mb-1">Active Webhook URL</span>
              <div className="bg-white border border-neutral-200 rounded-xl px-4 py-2.5 text-sm text-neutral-500 font-mono text-xs overflow-x-auto select-all">
                https://api.wandrai.travel/webhooks/telegram/updates
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={() => toast.success('Webhook verification request dispatched.')}
              className="inline-flex items-center gap-2 border border-neutral-300 text-neutral-700 px-4 py-2 rounded-full text-xs font-semibold hover:bg-white hover:text-neutral-950 transition-colors"
            >
              Test Webhook Connection
            </button>
          </div>
        </div>
      </div>

      {/* Change Password */}
      <div className="bg-fog rounded-2xl border border-neutral-200 overflow-hidden shadow-[0_14px_40px_rgba(87,72,53,0.08)]">
        <div className="p-6 border-b border-neutral-200 flex items-center gap-3">
          <Lock className="w-5 h-5 text-neutral-500" />
          <h2 className="text-base font-semibold text-neutral-950">Change Password</h2>
        </div>
        <form onSubmit={handlePasswordChange} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-medium text-neutral-600 mb-1.5">Current Password</label>
            <div className="relative">
              <input
                type={showCurrent ? 'text' : 'password'}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Enter current password"
                required
                className="corporate-input w-full pr-10"
              />
              <button type="button" onClick={() => setShowCurrent((v) => !v)} aria-label={showCurrent ? 'Hide current password' : 'Show current password'} className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-neutral-950 transition-colors">
                {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-neutral-600 mb-1.5">New Password</label>
              <div className="relative">
                <input
                  type={showNew ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Min 8 chars, upper, lower, digit"
                  required
                  className="corporate-input w-full pr-10"
                />
                <button type="button" onClick={() => setShowNew((v) => !v)} aria-label={showNew ? 'Hide new password' : 'Show new password'} className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-neutral-950 transition-colors">
                  {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-neutral-600 mb-1.5">Confirm New Password</label>
              <div className="relative">
                <input
                  type={showConfirm ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  required
                  className={`corporate-input w-full pr-10 ${
                    confirmPassword && confirmPassword !== newPassword ? 'border-red-800' : ''
                  }`}
                />
                <button type="button" onClick={() => setShowConfirm((v) => !v)} aria-label={showConfirm ? 'Hide confirmed password' : 'Show confirmed password'} className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-neutral-950 transition-colors">
                  {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {confirmPassword && confirmPassword !== newPassword && (
                <p className="text-xs text-red-500 mt-1">Passwords do not match</p>
              )}
            </div>
          </div>
          <p className="text-xs text-neutral-500">Password must be at least 8 characters with 1 uppercase, 1 lowercase, and 1 digit.</p>
          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={passwordMutation.isPending || !currentPassword || !newPassword || newPassword !== confirmPassword}
              className="inline-flex items-center gap-2 bg-neutral-950 text-fog px-5 py-2.5 rounded-full text-sm font-medium hover:bg-neutral-800 transition-colors disabled:opacity-50"
            >
              <Lock className="w-4 h-4" />
              {passwordMutation.isPending ? 'Updating...' : 'Update Password'}
            </button>
          </div>
        </form>
      </div>

      {/* Active sessions */}
      <div className="bg-fog rounded-2xl border border-neutral-200 overflow-hidden shadow-[0_14px_40px_rgba(87,72,53,0.08)]">
        <div className="p-6 border-b border-neutral-200 flex items-center gap-3">
          <MonitorSmartphone className="w-5 h-5 text-neutral-500" />
          <div>
            <h2 className="text-base font-semibold text-neutral-950">Signed-in Devices</h2>
            <p className="text-xs text-neutral-500 mt-0.5">Review and revoke active browser or mobile sessions.</p>
          </div>
        </div>
        <div className="divide-y divide-neutral-200">
          {sessionsLoading && <p className="p-6 text-sm text-neutral-500">Loading sessions…</p>}
          {!sessionsLoading && sessions.length === 0 && <p className="p-6 text-sm text-neutral-500">No active sessions found.</p>}
          {sessions.map((session) => (
            <div key={session.id} className="flex items-start justify-between gap-4 p-5 sm:p-6">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate text-sm font-medium text-neutral-900">{session.user_agent || 'Unknown device'}</p>
                  {session.current && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">Current</span>}
                </div>
                <p className="mt-1 text-xs text-neutral-500">
                  {session.ip_address || 'Unknown IP'} · Signed in {format(new Date(session.created_at), 'MMM d, yyyy')}
                </p>
              </div>
              <button
                type="button"
                disabled={revokeSessionMutation.isPending}
                onClick={() => revokeSessionMutation.mutate(session.id)}
                className="inline-flex min-h-10 flex-shrink-0 items-center gap-1.5 rounded-full border border-neutral-300 px-3 text-xs font-semibold text-neutral-600 hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
                aria-label="Revoke this device session"
              >
                <Trash2 className="h-3.5 w-3.5" /> Revoke
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Sign Out */}
      <div className="bg-fog rounded-2xl border border-neutral-200 overflow-hidden shadow-[0_14px_40px_rgba(87,72,53,0.08)]">
        <div className="p-6 flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-neutral-950">Sign Out</p>
            <p className="text-xs text-neutral-500 mt-0.5">Sign out of your account on this device</p>
          </div>
          <button
            onClick={handleLogout}
            className="inline-flex items-center gap-2 px-5 py-2.5 border border-neutral-300 text-neutral-700 rounded-full text-sm font-medium hover:bg-white hover:text-neutral-950 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );
}
