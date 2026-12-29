'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { authService } from '@/lib/auth-service';
import { CURRENCIES } from '@/lib/currency';
import { logger } from '@/lib/logger';
import { toast } from 'sonner';
import { format } from 'date-fns';
import Image from 'next/image';
import { MapPin, User, Phone, Lock, ShieldCheck, Calendar, Clock, LogOut, Eye, EyeOff, Save, Coins, Pencil, MailCheck, MonitorSmartphone, Trash2, Smartphone, ChevronRight } from 'lucide-react';
import { parseTimestamp } from '@/lib/utils';
import { Modal } from '@/components/ui/modal';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { HometownPanel } from '@/components/HometownPanel';
import { ListSkeleton } from '@/components/LoadingSkeleton';
import { isNativeApp } from '@/lib/native-auth';
import { isInstalled } from '@/lib/install-prompt';

const noop = () => () => {};
// Only in a browser tab: the phone apps and the installed web app already are the app.
const inBrowserTab = () => !isNativeApp() && !isInstalled();

/** "Chrome on macOS" from a user-agent string; the raw string is unreadable. */
function describeDevice(ua?: string | null) {
  if (!ua) return 'Unknown device';
  // The phone apps are web views: Android adds "; wv)", iOS leaves "Safari" out.
  const inApp = /; wv\)/.test(ua) || (/iPhone|iPad/.test(ua) && !/Safari\//.test(ua));
  const browser = inApp ? 'WandrAI app' : /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox'
    : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : /okhttp|Dalvik/i.test(ua) ? 'Android app' : /CFNetwork/.test(ua) ? 'iOS app' : 'Unknown browser';
  const os = /iPhone|iPad/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Mac OS X/.test(ua) ? 'macOS'
    : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : '';
  return os ? `${browser} on ${os}` : browser;
}

export default function SettingsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const askConfirm = useConfirm();
  const showGetApp = useSyncExternalStore(noop, inBrowserTab, () => false);

  // Profile form state
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [currencyPreference, setCurrencyPreference] = useState('USD');
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);

  // Password form state
  const [currentPassword, setCurrentPassword] = useState('');
  const [confirmSignOutHere, setConfirmSignOutHere] = useState(false);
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
      toast.success('Profile updated');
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
      toast.success('Password changed');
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
      toast.success('Verification email sent. Check your inbox.');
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
      toast.success('Device signed out');
    },
    onError: () => toast.error("Couldn't sign that device out. Try again."),
  });

  // This device first, then newest; a long list stays short until asked for.
  const [showAllDevices, setShowAllDevices] = useState(false);
  const currentSession = sessions.find((session) => session.current);
  const orderedSessions = [...sessions].sort((a, b) => Number(b.current) - Number(a.current));
  const visibleSessions = showAllDevices ? orderedSessions : orderedSessions.slice(0, 5);
  const otherCount = sessions.length - (currentSession ? 1 : 0);
  const revokeOthersMutation = useMutation({
    mutationFn: () => authService.revokeOtherSessions(currentSession!.id),
    onSuccess: (count) => {
      void queryClient.invalidateQueries({ queryKey: ['auth-sessions'] });
      toast.success(count === 1 ? 'Signed out 1 other device' : `Signed out ${count} other devices`);
    },
    onError: () => toast.error("Couldn't sign the other devices out. Try again."),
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
      toast.error('Choose an image file');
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
      toast.success('Photo chosen. Save changes to keep it.');
    } catch {
      toast.error('Couldn\'t read that image. Try another file.');
    } finally {
      setIsUploadingAvatar(false);
      e.target.value = '';
    }
  };

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  // Google-only accounts confirm with their email instead of a password.
  const noPassword = user?.has_password === false;
  const [linkSent, setLinkSent] = useState(false);
  const sendPasswordLink = useMutation({
    mutationFn: () => authService.forgotPassword(user!.email),
    onSuccess: () => { setLinkSent(true); toast.success('Check your email for the link'); },
    onError: () => toast.error("Couldn't send the link. Try again."),
  });
  const [deleteError, setDeleteError] = useState('');
  const deleteAccountMutation = useMutation({
    mutationFn: () => authService.deleteAccount(noPassword ? { confirm_email: deletePassword } : { password: deletePassword }),
    onSuccess: () => {
      queryClient.clear();
      toast.success('Your account and its data have been deleted');
      router.replace('/');
    },
    onError: (error: unknown) => {
      const detail = (error as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      setDeleteError(typeof detail === 'string' ? detail : "Couldn't delete your account. Try again.");
    },
  });
  const closeDelete = () => {
    if (deleteAccountMutation.isPending) return;
    setDeleteOpen(false);
    setDeletePassword('');
    setDeleteError('');
  };

  const handleLogout = async () => {
    await authService.logout();
    toast.success('Signed out');
    router.push('/login');
  };

  if (isLoading) {
    return (
      <div className="space-y-5"><ListSkeleton rows={3} label="Loading settings" /><ListSkeleton rows={4} label="Loading settings" /></div>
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
      {/* Header (phones: the title is in the top bar) */}
      <div className="hidden md:block max-md:[&+*]:!mt-0">
        <h1 className="font-serif text-4xl text-neutral-950 sm:text-5xl">Settings</h1>
        <p className="mt-2 text-sm text-neutral-500">Your profile, hometown, password and the devices you are signed in on.</p>
      </div>

      {/* Profile Information */}
      <div className="overflow-hidden surface">
        <div className="flex items-center gap-3 border-b border-line px-[18px] py-4 md:p-6">
          <User className="w-5 h-5 text-neutral-500" />
          <h2 className="text-base font-medium text-neutral-950">Profile</h2>
        </div>
        <form onSubmit={handleProfileSave} className="p-[18px] md:p-6 space-y-5">
          {/* Avatar preview */}
          <div className="flex items-center gap-4">
            <div className="relative w-14 h-14">
              <div className="w-14 h-14 rounded-2xl bg-forest border border-line flex items-center justify-center flex-shrink-0 overflow-hidden">
                {avatarUrl ? (
                  <Image src={avatarUrl} alt="Avatar" width={56} height={56} unoptimized className="h-full w-full object-cover" />
                ) : (
                  <span className="text-lg font-semibold text-fog">{initials}</span>
                )}
              </div>
              <label className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-signal text-white flex items-center justify-center cursor-pointer hover:bg-signal-hover transition-colors border border-white">
                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="sr-only">Choose a profile photo</span>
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
              <p className="mt-1 text-xs text-neutral-500">Use the pencil to choose a photo (up to 2 MB).</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="settings-name" className="block text-xs font-medium text-neutral-600 mb-1.5">Name</label>
              <input
                id="settings-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your full name"
                className="corporate-input w-full"
              />
            </div>
            <div>
              <label htmlFor="settings-email" className="block text-xs font-medium text-neutral-600 mb-1.5">Email</label>
              <input
                id="settings-email"
                type="email"
                value={user.email}
                readOnly
                className="corporate-input w-full cursor-not-allowed bg-neutral-50 text-neutral-500"
              />
            </div>
            <div>
              <label htmlFor="settings-phone" className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-neutral-600">
                <Phone className="w-3.5 h-3.5" aria-hidden="true" /> Phone
              </label>
              <input
                id="settings-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Your phone number"
                className="corporate-input w-full"
              />
            </div>
            <div>
              <label htmlFor="settings-currency" className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-neutral-600">
                <Coins className="w-3.5 h-3.5" aria-hidden="true" /> Currency
              </label>
              <select
                id="settings-currency"
                value={currencyPreference}
                onChange={(e) => setCurrencyPreference(e.target.value)}
                className="corporate-input w-full"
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
              className="inline-flex items-center gap-2 bg-signal text-white px-5 py-2.5 rounded-full text-sm font-medium hover:bg-signal-hover transition-colors disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {isUploadingAvatar ? 'Processing image...' : profileMutation.isPending ? 'Saving...' : 'Save changes'}
            </button>
          </div>
        </form>
      </div>

      {/* Hometown */}
      <div className="overflow-hidden surface">
        <div className="flex items-center gap-3 border-b border-line px-[18px] py-4 md:p-6">
          <MapPin className="w-5 h-5 text-neutral-500" />
          <h2 className="text-base font-medium text-neutral-950">Hometown</h2>
        </div>
        <div className="p-6">
          <HometownPanel key={user.hometown?.label ?? 'none'} user={user} />
        </div>
      </div>

      {/* Account Details */}
      <div className="overflow-hidden surface">
        <div className="flex items-center gap-3 border-b border-line px-[18px] py-4 md:p-6">
          <ShieldCheck className="w-5 h-5 text-neutral-500" />
          <h2 className="text-base font-medium text-neutral-950">Account</h2>
        </div>
        <div className="p-[18px] md:p-6 space-y-1">
          <div className="flex items-center justify-between py-3 border-b border-line">
            <div className="flex items-center gap-2 text-sm text-neutral-600">
              <ShieldCheck className="w-4 h-4" /> Status
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <span className={`px-3 py-1 rounded-full text-xs font-medium border ${
                user.is_active ? 'bg-mint-soft text-signal border-mint/30' : 'text-neutral-500 border-neutral-200'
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
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-mint-soft text-signal border border-mint/30 hover:bg-mint-soft disabled:opacity-50 transition-colors"
                >
                  <MailCheck className="w-3.5 h-3.5" />
                  {verifyEmailMutation.isPending ? 'Sending…' : 'Verify email'}
                </button>
              )}
            </div>
          </div>
          <div className="flex items-center justify-between py-3 border-b border-line">
            <div className="flex items-center gap-2 text-sm text-neutral-600">
              <Calendar className="w-4 h-4" /> Member since
            </div>
            <span className="text-sm text-neutral-950">
              {format(parseTimestamp(user.created_at), 'd MMM yyyy')}
            </span>
          </div>
          <div className="flex items-center justify-between py-3">
            <div className="flex items-center gap-2 text-sm text-neutral-600">
              <Clock className="w-4 h-4" /> Last signed in
            </div>
            <span className="text-sm text-neutral-950">
              {user.last_login
                ? format(parseTimestamp(user.last_login), "d MMM yyyy 'at' h:mm a")
                : 'Not yet'}
            </span>
          </div>
        </div>
      </div>

      {/* Change Password */}
      <div className="overflow-hidden surface">
        <div className="flex items-center gap-3 border-b border-line px-[18px] py-4 md:p-6">
          <Lock className="w-5 h-5 text-neutral-500" />
          <h2 className="text-base font-medium text-neutral-950">Password</h2>
        </div>
        {noPassword ? (
          <div className="p-[18px] md:p-6 space-y-4">
            <p className="text-sm leading-6 text-neutral-600">
              You sign in with Google. To also sign in with a password, we&apos;ll email you a link to set one.
            </p>
            <button
              type="button"
              onClick={() => sendPasswordLink.mutate()}
              disabled={sendPasswordLink.isPending || linkSent}
              className="inline-flex items-center gap-2 bg-signal text-white px-5 py-2.5 rounded-full text-sm font-medium hover:bg-signal-hover transition-colors disabled:opacity-50"
            >
              <Lock className="w-4 h-4" />
              {linkSent ? 'Link sent' : sendPasswordLink.isPending ? 'Sending…' : 'Email me a link'}
            </button>
          </div>
        ) : (
        <form onSubmit={handlePasswordChange} className="p-[18px] md:p-6 space-y-4">
          <div>
            <label htmlFor="settings-current-password" className="block text-xs font-medium text-neutral-600 mb-1.5">Current password</label>
            <div className="relative">
              <input
                id="settings-current-password"
                autoComplete="current-password"
                type={showCurrent ? 'text' : 'password'}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Your current password"
                required
                className="corporate-input w-full pr-11"
              />
              <button type="button" onClick={() => setShowCurrent((v) => !v)} aria-label={showCurrent ? 'Hide current password' : 'Show current password'} className="absolute right-0 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center text-neutral-500 hover:text-neutral-950 transition-colors">
                {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="settings-new-password" className="block text-xs font-medium text-neutral-600 mb-1.5">New password</label>
              <div className="relative">
                <input
                  id="settings-new-password"
                  autoComplete="new-password"
                  type={showNew ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  required
                  className="corporate-input w-full pr-11"
                />
                <button type="button" onClick={() => setShowNew((v) => !v)} aria-label={showNew ? 'Hide new password' : 'Show new password'} className="absolute right-0 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center text-neutral-500 hover:text-neutral-950 transition-colors">
                  {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <div>
              <label htmlFor="settings-confirm-password" className="block text-xs font-medium text-neutral-600 mb-1.5">Confirm new password</label>
              <div className="relative">
                <input
                  id="settings-confirm-password"
                  autoComplete="new-password"
                  type={showConfirm ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Type it again"
                  required
                  className={`corporate-input w-full pr-10 ${
                    confirmPassword && confirmPassword !== newPassword ? 'border-red-800' : ''
                  }`}
                />
                <button type="button" onClick={() => setShowConfirm((v) => !v)} aria-label={showConfirm ? 'Hide confirmed password' : 'Show confirmed password'} className="absolute right-0 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center text-neutral-500 hover:text-neutral-950 transition-colors">
                  {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {confirmPassword && confirmPassword !== newPassword && (
                <p className="text-xs text-red-700 mt-1" role="alert">The two passwords don&rsquo;t match.</p>
              )}
            </div>
          </div>
          <p className="text-xs text-neutral-500">Use at least 8 characters, with an uppercase letter, a lowercase letter and a number.</p>
          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={passwordMutation.isPending || !currentPassword || !newPassword || newPassword !== confirmPassword}
              className="inline-flex items-center gap-2 bg-signal text-white px-5 py-2.5 rounded-full text-sm font-medium hover:bg-signal-hover transition-colors disabled:opacity-50"
            >
              <Lock className="w-4 h-4" />
              {passwordMutation.isPending ? 'Updating...' : 'Update password'}
            </button>
          </div>
        </form>
        )}
      </div>

      {showGetApp && (
        <Link href="/get-app" className="surface flex items-center gap-3 px-[18px] py-4 md:p-6 hover:bg-fog">
          <Smartphone className="w-5 h-5 text-neutral-500" />
          <div>
            <h2 className="text-base font-medium text-neutral-950">Get the app</h2>
            <p className="mt-0.5 text-xs text-neutral-500">Install WandrAI on Android or iPhone.</p>
          </div>
          <ChevronRight className="ml-auto w-5 h-5 text-neutral-400" />
        </Link>
      )}

      {/* Active sessions */}
      <div className="overflow-hidden surface">
        <div className="flex items-center gap-3 border-b border-line px-[18px] py-4 md:p-6">
          <MonitorSmartphone className="w-5 h-5 text-neutral-500" />
          <div>
            <h2 className="text-base font-medium text-neutral-950">Signed-in devices</h2>
            <p className="mt-0.5 hidden text-xs text-neutral-500 md:block">Sign out any device you no longer use.</p>
          </div>
          {currentSession && otherCount > 0 && (
            <button
              type="button"
              disabled={revokeOthersMutation.isPending}
              onClick={async () => {
                const ok = await askConfirm({
                  title: 'Sign out all other devices?',
                  description: `${otherCount === 1 ? '1 other device' : `${otherCount} other devices`} will need to sign in again. This device stays signed in.`,
                  confirmLabel: 'Sign out others',
                  destructive: true,
                });
                if (ok) revokeOthersMutation.mutate();
              }}
              className="ml-auto inline-flex min-h-10 shrink-0 items-center whitespace-nowrap rounded-full border border-line px-3 text-xs font-medium text-neutral-700 hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
            >
              Sign out all others
            </button>
          )}
        </div>
        <div className="divide-y divide-line">
          {sessionsLoading && <p className="p-[18px] md:p-6 text-sm text-neutral-500">Loading devices…</p>}
          {!sessionsLoading && sessions.length === 0 && <p className="p-[18px] md:p-6 text-sm text-neutral-500">No other devices are signed in.</p>}
          {visibleSessions.map((session) => (
            <div key={session.id} className="flex items-start justify-between gap-4 p-5 sm:p-6">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate text-sm font-medium text-neutral-900">{describeDevice(session.user_agent)}</p>
                  {session.current && <span className="rounded-full bg-mint-soft px-2 py-0.5 text-xs font-medium text-ink">This device</span>}
                </div>
                <p className="mt-1 text-xs text-neutral-500">
                  {session.ip_address || 'Unknown IP'} · Signed in {format(parseTimestamp(session.created_at), 'd MMM yyyy')}
                </p>
              </div>
              <button
                type="button"
                disabled={revokeSessionMutation.isPending}
                onClick={() => (session.current ? setConfirmSignOutHere(true) : revokeSessionMutation.mutate(session.id))}
                className="inline-flex min-h-10 flex-shrink-0 items-center gap-1.5 rounded-full border border-line px-3 text-xs font-medium text-neutral-700 hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
                aria-label={`Sign out ${describeDevice(session.user_agent)}${session.current ? ' (this device)' : ''}`}
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" /> Sign out
              </button>
            </div>
          ))}
          {orderedSessions.length > 5 && (
            <button
              type="button"
              onClick={() => setShowAllDevices((v) => !v)}
              className="w-full p-4 text-center text-sm font-medium text-signal hover:bg-fog"
            >
              {showAllDevices ? 'Show fewer' : `Show all ${orderedSessions.length} devices`}
            </button>
          )}
        </div>
      </div>

      <Modal
        open={confirmSignOutHere}
        onClose={() => setConfirmSignOutHere(false)}
        title="Sign out of this device?"
        description="This is the device you are using now. You will go back to the sign-in page."
        footer={
          <>
            <button type="button" onClick={() => setConfirmSignOutHere(false)} className="rounded-full border border-line px-5 py-2.5 text-sm font-medium text-neutral-700 hover:bg-fog">
              Stay signed in
            </button>
            <button type="button" onClick={() => { setConfirmSignOutHere(false); void handleLogout(); }} className="rounded-full bg-red-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-red-800">
              Sign out
            </button>
          </>
        }
      />

      {/* Sign Out */}
      <div className="overflow-hidden surface">
        {/* Phones: one tappable row, as in the system Settings app. */}
        <button type="button" onClick={handleLogout} className="flex min-h-14 w-full items-center justify-center gap-2 text-[16px] font-medium text-red-600 active:bg-red-50 md:hidden">
          <LogOut className="h-4 w-4" aria-hidden="true" /> Sign out
        </button>
        <div className="hidden p-6 items-center justify-between md:flex">
          <div>
            <p className="text-sm font-medium text-neutral-950">Sign out</p>
            <p className="mt-0.5 hidden text-xs text-neutral-500 md:block">Sign out of WandrAI on this device.</p>
          </div>
          <button
            onClick={handleLogout}
            className="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-line px-4 text-sm font-medium text-neutral-700 transition-colors hover:bg-fog hover:text-neutral-950 md:px-5"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            Sign out
          </button>
        </div>
      </div>

      {/* Delete account */}
      <div className="overflow-hidden rounded-2xl bg-white md:rounded-3xl md:border md:border-red-200">
        <div className="flex flex-col gap-4 p-[18px] sm:flex-row sm:items-center sm:justify-between md:p-6">
          <div>
            <p className="text-sm font-medium text-neutral-950">Delete account</p>
            <p className="mt-0.5 max-w-md text-xs leading-5 text-neutral-500">
              Permanently delete your account, your trips and your passport. This can&apos;t be undone.{' '}
              <Link href="/privacy" className="font-medium text-signal hover:underline">How we handle your data</Link>
            </p>
          </div>
          <button
            type="button"
            onClick={() => setDeleteOpen(true)}
            className="inline-flex shrink-0 items-center gap-2 self-start rounded-full border border-red-200 px-5 py-2.5 text-sm font-medium text-red-700 transition-colors hover:bg-red-50 sm:self-auto"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Delete account
          </button>
        </div>
      </div>

      <Modal
        open={deleteOpen}
        onClose={closeDelete}
        title="Delete your account?"
        description="This permanently deletes your WandrAI account. It can't be undone."
        footer={
          <>
            <button type="button" onClick={closeDelete} className="rounded-full border border-line px-5 py-2.5 text-sm font-medium text-neutral-700 hover:bg-fog">
              Keep my account
            </button>
            <button
              type="button"
              disabled={!deletePassword || deleteAccountMutation.isPending}
              onClick={() => { setDeleteError(''); deleteAccountMutation.mutate(); }}
              className="inline-flex items-center gap-2 rounded-full bg-red-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-red-800 disabled:opacity-50"
            >
              {deleteAccountMutation.isPending ? 'Deleting…' : 'Delete account'}
            </button>
          </>
        }
      >
        <ul className="list-disc space-y-1.5 pl-5 text-sm leading-6 text-neutral-600">
          <li>Trips you own are deleted for everyone in them, with their plans, expenses, files and polls.</li>
          <li>On other people&apos;s trips you&apos;re shown as &ldquo;Former member&rdquo;. Expenses you added stay, so the group&apos;s totals still add up.</li>
          <li>Your passport, stamps and photos, Explore posts, saved trips and assistant chats are deleted.</li>
          <li>Every device you&apos;re signed in on is signed out.</li>
        </ul>
        <label htmlFor="delete-password" className="mt-5 block text-sm font-medium text-neutral-900">
          {noPassword ? <>Type <span className="font-semibold">{user?.email}</span> to confirm</> : 'Enter your password to confirm'}
        </label>
        <input
          id="delete-password"
          type={noPassword ? 'email' : 'password'}
          autoComplete={noPassword ? 'off' : 'current-password'}
          value={deletePassword}
          onChange={(e) => { setDeletePassword(e.target.value); setDeleteError(''); }}
          onKeyDown={(e) => { if (e.key === 'Enter' && deletePassword && !deleteAccountMutation.isPending) deleteAccountMutation.mutate(); }}
          className="mt-2 w-full rounded-xl border border-line bg-white px-4 py-3 text-sm text-neutral-900 focus:border-signal focus:outline-none focus:ring-2 focus:ring-signal/20"
        />
        {deleteError && <p role="alert" className="mt-2 text-sm text-red-700">{deleteError}</p>}
      </Modal>
    </div>
  );
}
