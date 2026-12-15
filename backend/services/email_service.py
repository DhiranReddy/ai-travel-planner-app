"""
Email Service for sending emails (invitations, notifications, etc.)
"""

import html
import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from typing import Optional
import os
from dotenv import load_dotenv
from backend.utils.logging_config import logger

load_dotenv()

def _env_clean(name: str, default: str = "") -> str:
    """Read env var and trim surrounding quotes/whitespace."""
    value = os.getenv(name, default)
    if value is None:
        return default
    return value.strip().strip('"').strip("'")


def _normalize_smtp_password(raw_password: str) -> str:
    """
    Normalize common Gmail App Password copy formats.

    Gmail shows app passwords grouped with spaces; remove internal spaces so
    either "abcd efgh ijkl mnop" or "abcdefghijklmnop" works.
    """
    return raw_password.replace(" ", "")


SMTP_HOST = _env_clean("SMTP_HOST", "smtp.gmail.com")
SMTP_PORT = int(_env_clean("SMTP_PORT", "587"))
SMTP_USERNAME = _env_clean("SMTP_USERNAME") or _env_clean("SMTP_USER")
SMTP_PASSWORD = _normalize_smtp_password(_env_clean("SMTP_PASSWORD"))
SMTP_FROM_EMAIL = _env_clean("SMTP_FROM_EMAIL") or _env_clean("SMTP_FROM") or SMTP_USERNAME
SMTP_FROM_NAME = _env_clean("SMTP_FROM_NAME", "WandrAI")
FRONTEND_URL = _env_clean("FRONTEND_URL", "http://localhost:3001")



def _h(value) -> str:
    """Escape user-controlled text (names, trip names) before it goes into email HTML."""
    return html.escape(str(value or ""))


class EmailService:
    """Service for sending emails"""
    
    def __init__(self):
        self.smtp_host = SMTP_HOST
        self.smtp_port = SMTP_PORT
        self.smtp_username = SMTP_USERNAME
        self.smtp_password = SMTP_PASSWORD
        self.from_email = SMTP_FROM_EMAIL
        self.from_name = SMTP_FROM_NAME
        self.frontend_url = FRONTEND_URL
    
    def _send_email(
        self,
        to_email: str,
        subject: str,
        html_content: str,
        text_content: Optional[str] = None
    ) -> bool:
        """
        Send an email.
        
        Args:
            to_email: Recipient email address
            subject: Email subject
            html_content: HTML email content
            text_content: Plain text fallback content
        
        Returns:
            True if sent successfully, False otherwise
        """
        try:
            # Create message
            msg = MIMEMultipart('alternative')
            msg['Subject'] = ' '.join(subject.split())  # no line breaks from trip names in headers
            msg['From'] = f"{self.from_name} <{self.from_email}>"
            msg['To'] = to_email
            
            # Add text and HTML parts
            if text_content:
                part1 = MIMEText(text_content, 'plain')
                msg.attach(part1)
            
            part2 = MIMEText(html_content, 'html')
            msg.attach(part2)
            
            # Send email
            with smtplib.SMTP(self.smtp_host, self.smtp_port, timeout=20) as server:
                server.starttls()
                if self.smtp_username and self.smtp_password:
                    server.login(self.smtp_username, self.smtp_password)
                server.send_message(msg)
            
            return True
        
        except smtplib.SMTPAuthenticationError as e:
            logger.error(
                "SMTP authentication failed. If using Gmail, set SMTP_USERNAME to your full Gmail address and "
                "SMTP_PASSWORD to a 16-character Google App Password (not your normal Gmail password)."
            )
            logger.error(f"Error sending email: {str(e)}")
            return False
        except Exception as e:
            logger.error(f"Error sending email: {str(e)}")
            return False

    def _base_html(self, icon_emoji: str, header_subtitle: str, body_html: str) -> str:
        """
        Generate a fully branded WandrAI email HTML wrapper.
        Dark charcoal header, cream body, brand orange CTA buttons.
        """
        return f'''<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Playfair+Display:wght@600;700&family=Inter:wght@400;500;600&display=swap');
    * {{ box-sizing: border-box; margin: 0; padding: 0; }}
    body {{ background-color: #F5F0E8; font-family: 'Inter', 'Segoe UI', Arial, sans-serif; color: #2e1e12; -webkit-font-smoothing: antialiased; }}
    .wrapper {{ max-width: 600px; margin: 32px auto; border-radius: 28px; overflow: hidden; box-shadow: 0 8px 40px rgba(46,30,18,0.12); }}
    /* Header */
    .header {{ background: linear-gradient(135deg, #2E1E12 0%, #3D2A1A 60%, #1A0F08 100%); padding: 40px 36px 32px; text-align: center; position: relative; }}
    .header-glow {{ position: absolute; top: -20px; left: 50%; transform: translateX(-50%); width: 200px; height: 200px; border-radius: 50%; background: radial-gradient(circle, rgba(192,92,56,0.25) 0%, transparent 70%); pointer-events: none; }}
    .brand-logo {{ display: inline-flex; align-items: center; gap: 8px; margin-bottom: 16px; }}
    .brand-icon {{ width: 40px; height: 40px; border-radius: 50%; background: #C05C38; display: flex; align-items: center; justify-content: center; font-size: 20px; line-height: 40px; text-align: center; }}
    .brand-name {{ font-family: 'Playfair Display', Georgia, serif; font-size: 26px; font-weight: 700; color: #ffffff; letter-spacing: 0.5px; }}
    .brand-name span {{ font-family: 'Inter', sans-serif; font-weight: 300; opacity: 0.85; font-size: 22px; }}
    .header-emoji {{ font-size: 42px; display: block; margin: 8px auto 12px; }}
    .header-sub {{ color: rgba(255,255,255,0.6); font-size: 12px; letter-spacing: 2px; text-transform: uppercase; font-weight: 500; }}
    /* Body */
    .body {{ background-color: #FFFDF8; padding: 40px 36px; border-left: 1px solid #E8DFD0; border-right: 1px solid #E8DFD0; }}
    .greeting {{ font-family: 'Playfair Display', Georgia, serif; font-size: 22px; font-weight: 600; color: #1a0f08; margin-bottom: 14px; }}
    .body p {{ color: #5a4f43; font-size: 15px; line-height: 1.7; margin-bottom: 14px; }}
    .highlight {{ color: #C05C38; font-weight: 600; }}
    /* Trip card */
    .trip-card {{ background: linear-gradient(135deg, #FFF8F3, #FFF0E6); border: 1px solid #F0DDD0; border-radius: 16px; padding: 20px 24px; margin: 24px 0; display: flex; align-items: center; gap: 16px; }}
    .trip-icon {{ width: 48px; height: 48px; border-radius: 12px; background: #C05C38; color: white; font-size: 22px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; text-align: center; line-height: 48px; }}
    .trip-info {{ flex: 1; }}
    .trip-name {{ font-family: 'Playfair Display', Georgia, serif; font-size: 17px; font-weight: 600; color: #1a0f08; }}
    .trip-meta {{ font-size: 12px; color: #8a7a6a; margin-top: 4px; }}
    /* CTA Button */
    .btn-container {{ text-align: center; margin: 28px 0 20px; }}
    .btn {{ display: inline-block; padding: 15px 38px; background: linear-gradient(135deg, #C05C38, #A84A28); color: #ffffff !important; text-decoration: none; border-radius: 9999px; font-weight: 600; font-size: 15px; letter-spacing: 0.3px; box-shadow: 0 6px 20px rgba(192,92,56,0.35); transition: all 0.2s; }}
    /* Divider */
    .divider {{ border: none; border-top: 1px solid #EDE5DB; margin: 24px 0; }}
    /* Link fallback box */
    .link-box {{ background: #F5F0E8; border: 1px solid #E0D5C8; border-radius: 12px; padding: 14px 18px; font-size: 12px; color: #8a7a6a; word-break: break-all; margin-top: 16px; font-family: monospace; }}
    /* Footer */
    .footer {{ background: #F5F0E8; border: 1px solid #E8DFD0; border-top: none; border-radius: 0 0 28px 28px; padding: 24px 36px; text-align: center; }}
    .footer-brand {{ font-family: 'Playfair Display', Georgia, serif; font-size: 14px; font-weight: 600; color: #8a7a6a; margin-bottom: 6px; }}
    .footer-tagline {{ font-size: 11px; color: #b0a090; letter-spacing: 1.5px; text-transform: uppercase; }}
    .footer-legal {{ font-size: 11px; color: #b0a090; margin-top: 12px; line-height: 1.6; }}
    /* Warning */
    .warning-box {{ background: #FEF3E8; border: 1px solid #F5D5B0; border-radius: 12px; padding: 14px 18px; margin: 20px 0; }}
    .warning-box p {{ color: #8a4800; margin: 0; font-size: 13px; }}
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="header">
      <div class="header-glow"></div>
      <div class="brand-logo">
        <div class="brand-icon">✈️</div>
        <div class="brand-name">Wandr<span>AI</span></div>
      </div>
      <span class="header-emoji">{icon_emoji}</span>
      <p class="header-sub">{header_subtitle}</p>
    </div>
    <div class="body">
      {body_html}
    </div>
    <div class="footer">
      <div class="footer-brand">WandrAI</div>
      <div class="footer-tagline">Plan less. Wander more.</div>
      <div class="footer-legal">You received this email because of your WandrAI account.<br/>If you didn't expect this, you can safely ignore it.</div>
    </div>
  </div>
</body>
</html>'''
    
    def send_invitation_email(
        self,
        to_email: str,
        to_name: str,
        trip_name: str,
        inviter_name: str,
        invitation_token: str
    ) -> bool:
        """
        Send trip invitation email.
        
        Args:
            to_email: Invitee email address
            to_name: Invitee name
            trip_name: Name of the trip
            inviter_name: Name of the person sending invitation
            invitation_token: Unique invitation token
        
        Returns:
            True if sent successfully
        """
        invitation_url = f"{self.frontend_url}/invitations/{invitation_token}"
        
        subject = f"You're invited to join '{trip_name}'!"
        
        body_html = f"""
        <div class="greeting">Hi {_h(to_name)},</div>
        <p><span class="highlight">{_h(inviter_name)}</span> has invited you to join a trip!</p>
        
        <div class="trip-card">
          <div class="trip-icon">🗺️</div>
          <div class="trip-info">
            <div class="trip-name">{_h(trip_name)}</div>
            <div class="trip-meta">You've been invited as a collaborator.</div>
          </div>
        </div>
        
        <p>Join the trip to help plan the itinerary, split expenses, and coordinate details with the group.</p>
        
        <div class="btn-container">
          <a href="{invitation_url}" class="btn">View &amp; Accept Invitation</a>
        </div>
        
        <hr class="divider" />
        <p style="font-size: 13px; color: #8a7a6a;">Or copy and paste this link into your browser:</p>
        <div class="link-box">{invitation_url}</div>
        """
        
        html_content = self._base_html(
            icon_emoji="👋",
            header_subtitle="NEW TRIP INVITATION",
            body_html=body_html
        )
        
        text_content = f"""
        Hi {to_name},
        
        {inviter_name} has invited you to join the trip: {trip_name}
        
        Click the link below to view the trip details and accept the invitation:
        {invitation_url}
        
        This invitation was sent by WandrAI - Plan less. Wander more.
        If you didn't expect this invitation, you can safely ignore this email.
        """
        
        return self._send_email(to_email, subject, html_content, text_content)

    def send_questionnaire_reminder(
        self,
        to_email: str,
        to_name: str,
        trip_name: str,
        questionnaire_url: str
    ) -> bool:
        """
        Send questionnaire completion reminder.
        
        Args:
            to_email: Participant email
            to_name: Participant name
            trip_name: Name of the trip
            questionnaire_url: URL to questionnaire
        
        Returns:
            True if sent successfully
        """
        subject = f"Reminder: Complete your questionnaire for '{trip_name}'"
        
        body_html = f"""
        <div class="greeting">Hi {_h(to_name)},</div>
        <p>This is a friendly reminder to complete your travel questionnaire for: <strong class="highlight">{_h(trip_name)}</strong></p>
        <p>Your preferences help us create the perfect itinerary for everyone in the group!</p>
        
        <div class="btn-container">
            <a href="{questionnaire_url}" class="btn">Complete Questionnaire</a>
        </div>
        """
        
        html_content = self._base_html(
            icon_emoji="📋",
            header_subtitle="ACTION REQUIRED",
            body_html=body_html
        )
        
        text_content = f"""
        Hi {to_name},
        
        This is a friendly reminder to complete your travel questionnaire for: {trip_name}
        
        Your preferences help us create the perfect itinerary for everyone!
        
        Complete the questionnaire here: {questionnaire_url}
        
        WandrAI
        """
        
        return self._send_email(to_email, subject, html_content, text_content)

    def send_password_reset_email(
        self,
        to_email: str,
        to_name: str,
        reset_token: str
    ) -> bool:
        """
        Send password reset email.
        
        Args:
            to_email: User email
            to_name: User name
            reset_token: Password reset token
        
        Returns:
            True if sent successfully
        """
        reset_url = f"{self.frontend_url}/reset-password?token={reset_token}"
        
        subject = "Reset Your Password - WandrAI"
        
        body_html = f"""
        <div class="greeting">Hi {_h(to_name)},</div>
        <p>We received a request to reset the password for your WandrAI account.</p>
        <p>Click the button below to set a new password:</p>
        
        <div class="btn-container">
            <a href="{reset_url}" class="btn">Reset Password</a>
        </div>
        
        <div class="warning-box">
            <p><strong>Note:</strong> This link will expire in 1 hour.</p>
        </div>
        
        <p>If you didn't request a password reset, you can safely ignore this email.</p>
        """
        
        html_content = self._base_html(
            icon_emoji="🔐",
            header_subtitle="SECURITY UPDATE",
            body_html=body_html
        )
        
        text_content = f"""
        Hi {to_name},
        
        We received a request to reset your password for your WandrAI account.
        
        Click the link below to reset your password:
        {reset_url}
        
        This link will expire in 1 hour.
        
        If you didn't request a password reset, please ignore this email or contact support if you have concerns.
        
        WandrAI
        """
        
        return self._send_email(to_email, subject, html_content, text_content)

    def send_verification_email(
        self,
        to_email: str,
        to_name: str,
        verification_token: str
    ) -> bool:
        """
        Send account email verification message.

        Args:
            to_email: User email
            to_name: User name
            verification_token: Email verification token

        Returns:
            True if sent successfully
        """
        verify_url = f"{self.frontend_url}/verify-email?token={verification_token}"

        subject = "Verify Your Email - WandrAI"

        body_html = f"""
        <div class="greeting">Hi {_h(to_name)},</div>
        <p>Thanks for joining WandrAI! Please verify your email address to secure your account and unlock all features.</p>
        
        <div class="btn-container">
            <a href="{verify_url}" class="btn">Verify Email</a>
        </div>
        
        <p style="font-size: 13px; color: #8a7a6a;">This link will expire in 24 hours.</p>
        """
        
        html_content = self._base_html(
            icon_emoji="✨",
            header_subtitle="WELCOME TO WANDRAI",
            body_html=body_html
        )

        text_content = f"""
        Hi {to_name},

        Please verify your email address for your WandrAI account.

        Verify here: {verify_url}

        This link expires in 24 hours.

        WandrAI
        """

        return self._send_email(to_email, subject, html_content, text_content)


# Create singleton instance
email_service = EmailService()

