"use client"

import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Copy, Check, Share2, Lock, Eye } from 'lucide-react';
import { toast } from 'sonner';
import { useConfirm } from '@/components/ui/confirm-dialog';

interface ShareDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  tripId: string
  tripName: string
  shareData?: {
    share_token: string
    share_url: string
    is_active: boolean
    share_settings: {
      allow_viewing: boolean
      allow_downloading: boolean
      requires_password: boolean
      password?: string
    }
  } | null
  onGenerateLink: () => Promise<void>
  onUpdateSettings: (settings: any) => Promise<void>
  onRevokeLink: () => Promise<void>
}

export default function ShareDialog({
  open,
  onOpenChange,
  tripId,
  tripName,
  shareData,
  onGenerateLink,
  onUpdateSettings,
  onRevokeLink
}: ShareDialogProps) {
  const [copied, setCopied] = useState(false)
  const [loading, setLoading] = useState(false)
  
  // Local settings state
  const [allowViewing, setAllowViewing] = useState(shareData?.share_settings?.allow_viewing ?? true)
  const [requiresPassword, setRequiresPassword] = useState(shareData?.share_settings?.requires_password ?? false)
  const [password, setPassword] = useState(shareData?.share_settings?.password ?? '')

  // Re-sync local settings when new share data arrives (adjusting state during render).
  const [settingsSource, setSettingsSource] = useState(shareData)
  if (shareData && shareData !== settingsSource) {
    setSettingsSource(shareData)
    setAllowViewing(shareData.share_settings?.allow_viewing ?? true)
    setRequiresPassword(shareData.share_settings?.requires_password ?? false)
    setPassword(shareData.share_settings?.password ?? '')
  }

  const askConfirm = useConfirm()

  if (!open) return null

  const handleCopyLink = async () => {
    if (!shareData?.share_url) return
    
    try {
      await navigator.clipboard.writeText(shareData.share_url)
      setCopied(true)
      toast.success('Link copied to clipboard')
      setTimeout(() => setCopied(false), 2000)
    } catch (error) {
      toast.error('Failed to copy link')
    }
  }

  const handleGenerateLink = async () => {
    setLoading(true)
    try {
      await onGenerateLink()
      toast.success('Share link generated')
    } catch (error) {
      toast.error('Failed to generate link')
    } finally {
      setLoading(false)
    }
  }

  const handleUpdateSettings = async () => {
    setLoading(true)
    try {
      await onUpdateSettings({
        allow_viewing: allowViewing,
        requires_password: requiresPassword,
        password: requiresPassword && password.trim() ? password : undefined
      })
    } catch (error) {
      // Error handled by parent
    } finally {
      setLoading(false)
    }
  }

  const handleRevokeLink = async () => {
    if (!(await askConfirm({
      title: 'Turn off this link?',
      description: 'Anyone who opens the current link will see an error. You can create a new link later.',
      confirmLabel: 'Turn off link',
      destructive: true,
    }))) return
    
    setLoading(true)
    try {
      await onRevokeLink()
    } catch (error) {
      // Error handled by parent
    } finally {
      setLoading(false)
    }
  }

  return createPortal((
    <div className="fixed inset-0 z-[60] flex animate-overlay-in items-center justify-center p-4 bg-forest/40 backdrop-blur-sm" onClick={() => onOpenChange(false)}>
      <div className="bg-white border border-neutral-100 rounded-2xl max-w-lg w-full p-6 space-y-6 animate-pop-in" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div>
          <h2 className="text-xl font-semibold text-neutral-900 flex items-center gap-2 mb-2">
            <Share2 className="h-5 w-5" />
            Share Trip: {tripName}
          </h2>
          <p className="text-sm text-neutral-500">
            Create an unlisted link to share your trip with selected people
          </p>
        </div>

        {!shareData?.is_active ? (
          <div className="text-center py-8">
            <div className="mb-4 mx-auto w-12 h-12 rounded-full bg-blue-500/20 flex items-center justify-center">
              <Share2 className="h-6 w-6 text-signal" />
            </div>
            <h3 className="text-lg font-semibold mb-2 text-neutral-900">Share Your Trip</h3>
            <p className="text-sm text-neutral-500 mb-6">
                Generate an unlisted link. Only people who have the link can open it.
            </p>
            <button
              onClick={handleGenerateLink}
              disabled={loading}
              className="inline-flex items-center gap-2 px-6 py-3 bg-white text-neutral-900 border border-neutral-200 rounded-full text-sm font-medium hover:bg-neutral-200 transition-colors disabled:opacity-50"
            >
              Generate Share Link
            </button>
          </div>
        ) : (
          <>
            {/* Share Link */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium text-neutral-900">Share Link</label>
                <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                  Link active
                </span>
              </div>
              <div className="flex gap-2">
                <input
                  value={shareData?.share_url || ''}
                  readOnly
                  className="flex-1 bg-white border border-neutral-200 rounded-lg px-3 py-2 text-sm text-neutral-900 font-mono"
                />
                <button
                  onClick={handleCopyLink}
                  className="px-4 py-2 border border-neutral-200 rounded-lg text-neutral-900 hover:bg-white transition-colors"
                >
                  {copied ? (
                    <Check className="h-4 w-4 text-emerald-500" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                </button>
              </div>
              <p className="text-xs text-neutral-500 font-medium">
                Anyone with this link can view the trip. This does not publish it to Explore.
              </p>
            </div>

            {/* Privacy Settings */}
            <div className="space-y-4 border-t border-neutral-100 pt-4">
              <h4 className="font-semibold text-sm text-neutral-900">Privacy Settings</h4>
              
              <label className="flex items-center justify-between cursor-pointer">
                <div className="flex items-center gap-2">
                  <Eye className="h-4 w-4 text-neutral-500" />
                  <span className="text-sm text-neutral-900">Allow viewing trip details</span>
                </div>
                <input
                  type="checkbox"
                  checked={allowViewing}
                  onChange={(e) => setAllowViewing(e.target.checked)}
                  className="w-10 h-5 appearance-none bg-neutral-100 rounded-full relative cursor-pointer transition-colors checked:bg-white before:content-[''] before:absolute before:w-4 before:h-4 before:rounded-full before:bg-white before:top-0.5 before:left-0.5 before:transition-all checked:before:left-5"
                />
              </label>

              <label className="flex items-center justify-between cursor-pointer">
                <div className="flex items-center gap-2">
                  <Lock className="h-4 w-4 text-neutral-500" />
                  <span className="text-sm text-neutral-900">Require password</span>
                </div>
                <input
                  type="checkbox"
                  checked={requiresPassword}
                  onChange={(e) => setRequiresPassword(e.target.checked)}
                  className="w-10 h-5 appearance-none bg-neutral-100 rounded-full relative cursor-pointer transition-colors checked:bg-white before:content-[''] before:absolute before:w-4 before:h-4 before:rounded-full before:bg-white before:top-0.5 before:left-0.5 before:transition-all checked:before:left-5"
                />
              </label>

              {requiresPassword && (
                <div className="ml-6 space-y-2">
                  <label htmlFor="share-password" className="text-sm font-medium text-neutral-900">Password</label>
                  <input
                    id="share-password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="new-password"
                    placeholder="Set an 8+ character password"
                    className="w-full bg-white border border-neutral-200 rounded-lg px-3 py-2 text-sm text-neutral-900"
                  />
                </div>
              )}
            </div>

            {/* Action Buttons */}
            <div className="flex gap-3">
              <button
                onClick={handleUpdateSettings}
                disabled={loading}
                className="flex-1 px-4 py-2.5 bg-white text-neutral-900 border border-neutral-200 rounded-full text-sm font-medium hover:bg-neutral-200 transition-colors disabled:opacity-50"
              >
                Save Settings
              </button>
              <button
                onClick={handleRevokeLink}
                disabled={loading}
                className="flex-1 px-4 py-2.5 border border-red-500/50 text-red-600 rounded-full text-sm font-medium hover:bg-red-500/10 transition-colors disabled:opacity-50"
              >
                Revoke Link
              </button>
            </div>
          </>
        )}

        {/* Close Button */}
        <button
          onClick={() => onOpenChange(false)}
          className="w-full px-4 py-2.5 border border-neutral-200 text-neutral-900 rounded-full text-sm font-medium hover:bg-white transition-colors"
        >
          Close
        </button>
      </div>
    </div>), document.body
  )
}
