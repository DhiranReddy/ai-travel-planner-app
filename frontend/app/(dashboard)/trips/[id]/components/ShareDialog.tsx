"use client"

import React, { useState } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { Copy, Check, Share2, Lock, Eye, Download, QrCode } from 'lucide-react'
import { useToast } from '@/hooks/use-toast'

interface ShareDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  tripId: string
  tripName: string
  shareData?: {
    share_token: string
    share_url: string
    is_public: boolean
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
  const { toast } = useToast()
  const [copied, setCopied] = useState(false)
  const [loading, setLoading] = useState(false)
  
  // Local settings state
  const [allowViewing, setAllowViewing] = useState(shareData?.share_settings?.allow_viewing ?? true)
  const [allowDownloading, setAllowDownloading] = useState(shareData?.share_settings?.allow_downloading ?? false)
  const [requiresPassword, setRequiresPassword] = useState(shareData?.share_settings?.requires_password ?? false)
  const [password, setPassword] = useState(shareData?.share_settings?.password ?? '')

  const handleCopyLink = async () => {
    if (!shareData?.share_url) return
    
    try {
      await navigator.clipboard.writeText(shareData.share_url)
      setCopied(true)
      toast({
        title: "Link copied!",
        description: "Share link copied to clipboard",
      })
      setTimeout(() => setCopied(false), 2000)
    } catch (error) {
      toast({
        title: "Copy failed",
        description: "Please copy the link manually",
        variant: "destructive",
      })
    }
  }

  const handleGenerateLink = async () => {
    setLoading(true)
    try {
      await onGenerateLink()
      toast({
        title: "Share link generated",
        description: "Your trip is now shareable",
      })
    } catch (error) {
      toast({
        title: "Failed to generate link",
        description: "Please try again",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  const handleUpdateSettings = async () => {
    setLoading(true)
    try {
      await onUpdateSettings({
        allow_viewing: allowViewing,
        allow_downloading: allowDownloading,
        requires_password: requiresPassword,
        password: requiresPassword ? password : undefined
      })
      toast({
        title: "Settings updated",
        description: "Share settings have been saved",
      })
    } catch (error) {
      toast({
        title: "Failed to update settings",
        description: "Please try again",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  const handleRevokeLink = async () => {
    if (!confirm('Are you sure you want to revoke this share link? People with the link will no longer be able to access your trip.')) {
      return
    }
    
    setLoading(true)
    try {
      await onRevokeLink()
      toast({
        title: "Link revoked",
        description: "Your trip is no longer publicly shared",
      })
    } catch (error) {
      toast({
        title: "Failed to revoke link",
        description: "Please try again",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[550px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Share2 className="h-5 w-5" />
            Share Trip: {tripName}
          </DialogTitle>
          <DialogDescription>
            Create a public link to share your trip with others
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 py-4">
          {!shareData?.is_public ? (
            <div className="text-center py-8">
              <div className="mb-4 mx-auto w-12 h-12 rounded-full bg-blue-100 dark:bg-blue-900 flex items-center justify-center">
                <Share2 className="h-6 w-6 text-blue-600 dark:text-blue-400" />
              </div>
              <h3 className="text-lg font-semibold mb-2">Share Your Trip</h3>
              <p className="text-sm text-neutral-600 dark:text-neutral-400 mb-6">
                Generate a public link that others can use to view your trip details
              </p>
              <Button onClick={handleGenerateLink} disabled={loading}>
                Generate Share Link
              </Button>
            </div>
          ) : (
            <>
              {/* Share Link Section */}
              <div className="space-y-2">
                <Label>Share Link</Label>
                <div className="flex gap-2">
                  <Input
                    value={shareData?.share_url || ''}
                    readOnly
                    className="font-mono text-sm"
                  />
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={handleCopyLink}
                    disabled={!shareData?.share_url}
                  >
                    {copied ? (
                      <Check className="h-4 w-4 text-green-600" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                  </Button>
                </div>
                <p className="text-xs text-neutral-500">
                  Anyone with this link can access your trip
                </p>
              </div>

              {/* Privacy Settings */}
              <div className="space-y-4 border-t pt-4">
                <h4 className="font-semibold text-sm">Privacy Settings</h4>
                
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Eye className="h-4 w-4 text-neutral-500" />
                    <Label htmlFor="allow-viewing" className="cursor-pointer">
                      Allow viewing trip details
                    </Label>
                  </div>
                  <Switch
                    id="allow-viewing"
                    checked={allowViewing}
                    onCheckedChange={setAllowViewing}
                  />
                </div>

                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Download className="h-4 w-4 text-neutral-500" />
                    <Label htmlFor="allow-downloading" className="cursor-pointer">
                      Allow downloading photos
                    </Label>
                  </div>
                  <Switch
                    id="allow-downloading"
                    checked={allowDownloading}
                    onCheckedChange={setAllowDownloading}
                  />
                </div>

                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Lock className="h-4 w-4 text-neutral-500" />
                    <Label htmlFor="require-password" className="cursor-pointer">
                      Require password
                    </Label>
                  </div>
                  <Switch
                    id="require-password"
                    checked={requiresPassword}
                    onCheckedChange={setRequiresPassword}
                  />
                </div>

                {requiresPassword && (
                  <div className="ml-6 space-y-2">
                    <Label htmlFor="password">Password</Label>
                    <Input
                      id="password"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter password"
                    />
                  </div>
                )}
              </div>

              {/* Save Settings Button */}
              <Button 
                onClick={handleUpdateSettings} 
                disabled={loading}
                className="w-full"
              >
                Save Settings
              </Button>

              {/* Revoke Link */}
              <div className="border-t pt-4">
                <Button
                  variant="destructive"
                  onClick={handleRevokeLink}
                  disabled={loading}
                  className="w-full"
                >
                  Revoke Share Link
                </Button>
                <p className="text-xs text-neutral-500 mt-2 text-center">
                  This will make your trip private again
                </p>
              </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
