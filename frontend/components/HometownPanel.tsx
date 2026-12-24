'use client';

import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { BadgeCheck, Camera, ImageUp, Loader2, MapPin } from 'lucide-react';
import type { User } from '@/lib/auth-service';
import { currentPosition, hometownService } from '@/lib/hometown-service';
import { PHOTO_ACCEPT, isImageFile } from '@/lib/image-files';

const errorText = (error: any, fallback: string) => error?.response?.data?.detail || error?.message || fallback;

export function HometownBadge({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full bg-mint-soft px-2.5 py-0.5 text-xs font-medium text-signal ${className}`}>
      <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" /> Hometown verified
    </span>
  );
}

/** Type a hometown and save it. */
export function HometownForm({ initial = '', onSaved, submitLabel = 'Save hometown', autoFocus = false }: {
  initial?: string;
  onSaved: (user: User) => void;
  submitLabel?: string;
  autoFocus?: boolean;
}) {
  const [place, setPlace] = useState(initial);
  const [saving, setSaving] = useState(false);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (place.trim().length < 2) return;
    setSaving(true);
    try {
      onSaved(await hometownService.set(place.trim()));
    } catch (error) {
      toast.error(errorText(error, 'Couldn’t save your hometown. Try again.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className="flex flex-col gap-2 sm:flex-row">
      <label htmlFor="hometown-place" className="sr-only">Hometown</label>
      <input
        id="hometown-place"
        value={place}
        onChange={(e) => setPlace(e.target.value)}
        placeholder="City, Country"
        autoComplete="address-level2"
        autoFocus={autoFocus}
        className="min-w-0 flex-1 rounded-xl border border-line bg-white px-4 py-2.5 text-sm text-ink placeholder:text-muted focus:border-signal focus:outline-none focus:ring-2 focus:ring-signal/20"
      />
      <button
        type="submit"
        disabled={saving || place.trim().length < 2}
        className="inline-flex items-center justify-center gap-2 rounded-full bg-signal px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-signal-hover disabled:opacity-50"
      >
        {saving && <Loader2 className="h-4 w-4 animate-spin" />} {submitLabel}
      </button>
    </form>
  );
}

/** The two ways to prove a hometown: a photo taken there, or a selfie plus current location. */
export function HometownVerify({ user, onVerified }: { user: User; onVerified: (user: User) => void }) {
  const photoInput = useRef<HTMLInputElement>(null);
  const selfieInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<null | 'photo' | 'selfie'>(null);
  const label = user.hometown?.label ?? 'your hometown';

  const pick = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return null;
    if (!isImageFile(file)) {
      toast.error('Choose a photo: JPG, PNG or iPhone HEIC.');
      return null;
    }
    return file;
  };

  const withPhoto = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = pick(event);
    if (!file) return;
    setBusy('photo');
    try {
      onVerified(await hometownService.verifyWithPhoto(file));
      toast.success(`${label} is verified as your hometown.`);
    } catch (error) {
      toast.error(errorText(error, 'Couldn’t check that photo. Try another one.'));
    } finally {
      setBusy(null);
    }
  };

  const withSelfie = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = pick(event);
    if (!file) return;
    setBusy('selfie');
    try {
      const fix = await currentPosition();
      onVerified(await hometownService.verifyWithSelfie(file, fix));
      toast.success(`${label} is verified as your hometown.`);
    } catch (error) {
      toast.error(errorText(error, 'Couldn’t verify with that selfie. Try again.'));
    } finally {
      setBusy(null);
    }
  };

  const option = 'flex w-full items-start gap-3 rounded-2xl border border-line bg-white p-4 text-left transition-colors hover:border-signal/40 hover:bg-fog/60 disabled:opacity-60';
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <button type="button" className={option} disabled={!!busy} onClick={() => selfieInput.current?.click()}>
        {busy === 'selfie' ? <Loader2 className="mt-0.5 h-5 w-5 shrink-0 animate-spin text-signal" /> : <Camera className="mt-0.5 h-5 w-5 shrink-0 text-signal" aria-hidden="true" />}
        <span>
          <span className="block text-sm font-medium text-ink">Take a selfie at home</span>
          <span className="mt-0.5 block text-xs leading-5 text-muted">We check your phone’s current location is in {label}.</span>
        </span>
      </button>
      <button type="button" className={option} disabled={!!busy} onClick={() => photoInput.current?.click()}>
        {busy === 'photo' ? <Loader2 className="mt-0.5 h-5 w-5 shrink-0 animate-spin text-signal" /> : <ImageUp className="mt-0.5 h-5 w-5 shrink-0 text-signal" aria-hidden="true" />}
        <span>
          <span className="block text-sm font-medium text-ink">Upload a photo from home</span>
          <span className="mt-0.5 block text-xs leading-5 text-muted">An original camera photo with location on. We read where it was taken.</span>
        </span>
      </button>
      <input ref={selfieInput} type="file" accept="image/*" capture="user" className="hidden" onChange={withSelfie} />
      <input ref={photoInput} type="file" accept={PHOTO_ACCEPT} className="hidden" onChange={withPhoto} />
      <p className="text-xs text-muted sm:col-span-2">Neither picture is kept. We only save that your hometown is verified.</p>
    </div>
  );
}

/** Hometown section for Settings: where it is, whether it's verified, change or verify it. */
export function HometownPanel({ user }: { user: User }) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(!user.hometown);
  const home = user.hometown;
  const update = (next: User) => {
    queryClient.setQueryData(['me'], next);
    queryClient.invalidateQueries({ queryKey: ['passport-card'] });
    queryClient.invalidateQueries({ queryKey: ['passport-stamps'] });
    setEditing(false);
  };

  return (
    <div className="space-y-5">
      {home && !editing ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <MapPin className="h-4 w-4 text-muted" aria-hidden="true" />
          <span className="text-sm font-medium text-ink">{home.label}</span>
          {home.verified
            ? <HometownBadge />
            : <span className="rounded-full bg-[#fbf6ee] px-2.5 py-0.5 text-xs font-medium text-brass">Not verified</span>}
          <button type="button" onClick={() => setEditing(true)} className="-my-2 ml-auto min-h-11 px-1 text-sm font-medium text-signal hover:underline">Change</button>
        </div>
      ) : (
        <div className="space-y-2">
          <HometownForm initial={home?.label ?? ''} onSaved={update} />
          {home && (
            <p className="text-xs text-muted">
              A new hometown has to be verified again.{' '}
              <button type="button" onClick={() => setEditing(false)} className="font-medium text-ink hover:underline">Keep {home.label}</button>
            </p>
          )}
        </div>
      )}
      {home && !home.verified && !editing && <HometownVerify user={user} onVerified={update} />}
      <p className="text-xs leading-5 text-muted">New trips start from your hometown, and photos from home don’t count as countries or cities visited in your passport.</p>
    </div>
  );
}
