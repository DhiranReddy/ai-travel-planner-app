"""
Email Service for sending emails (invitations, notifications, etc.)
"""

import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from typing import List, Optional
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
SMTP_FROM_NAME = _env_clean("SMTP_FROM_NAME", "Surfr")
FRONTEND_URL = _env_clean("FRONTEND_URL", "http://localhost:3001")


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
            msg['Subject'] = subject
            msg['From'] = f"{self.from_name} <{self.from_email}>"
            msg['To'] = to_email
            
            # Add text and HTML parts
            if text_content:
                part1 = MIMEText(text_content, 'plain')
                msg.attach(part1)
            
            part2 = MIMEText(html_content, 'html')
            msg.attach(part2)
            
            # Send email
            with smtplib.SMTP(self.smtp_host, self.smtp_port) as server:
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
        
        html_content = f"""
        <!DOCTYPE html>
        <html>
        <head>
            <style>
                body {{ font-family: 'Segoe UI', Arial, sans-serif; line-height: 1.6; color: #e2e8f0; background-color: #0a0a0a; margin: 0; padding: 0; }}
                .container {{ max-width: 600px; margin: 0 auto; padding: 20px; }}
                .header {{ background: linear-gradient(135deg, #1e293b 0%, #0f172a 100%); border: 1px solid #334155; border-radius: 12px 12px 0 0; padding: 32px 24px; text-align: center; }}
                .brand {{ font-size: 26px; font-weight: 300; letter-spacing: 2px; color: #ffffff; }}
                .brand span {{ color: #38bdf8; }}
                .content {{ background-color: #111827; border: 1px solid #1f2937; border-top: none; padding: 32px 24px; }}
                h2 {{ color: #f1f5f9; font-weight: 400; margin-top: 0; }}
                p {{ color: #94a3b8; }}
                .trip-name {{ color: #38bdf8; font-weight: 600; }}
                .button {{ display: inline-block; padding: 14px 28px; background: linear-gradient(135deg, #2563eb, #7c3aed); color: white !important; text-decoration: none; border-radius: 8px; margin: 20px 0; font-weight: 500; letter-spacing: 0.5px; }}
                .link-box {{ background-color: #1e293b; border: 1px solid #334155; border-radius: 6px; padding: 12px 16px; word-break: break-all; font-size: 13px; color: #64748b; }}
                .footer {{ background-color: #0f172a; border: 1px solid #1f2937; border-top: none; border-radius: 0 0 12px 12px; padding: 20px 24px; text-align: center; font-size: 12px; color: #475569; }}
            </style>
        </head>
        <body>
            <div class="container">
                <div class="header">
                    <div class="brand">Surfr</div>
                    <p style="color: #64748b; margin: 6px 0 0; font-size: 13px; letter-spacing: 1px;">Plan fast. Travel smart. Powered by AI.</p>
                </div>
                <div class="content">
                    <h2>Hi {to_name},</h2>
                    <p><strong style="color: #e2e8f0;">{inviter_name}</strong> has invited you to join the trip: <span class="trip-name">{trip_name}</span></p>
                    <p>Click the button below to view the trip details and accept the invitation:</p>
                    <p style="text-align: center;">
                        <a href="{invitation_url}" class="button">View &amp; Accept Invitation</a>
                    </p>
                    <p style="font-size: 13px;">Or copy and paste this link into your browser:</p>
                    <div class="link-box">{invitation_url}</div>
                </div>
                <div class="footer">
                    <p>This invitation was sent by Surfr &mdash; Plan fast. Travel smart. Powered by AI.</p>
                    <p>If you didn't expect this invitation, you can safely ignore this email.</p>
                </div>
            </div>
        </body>
        </html>
        """
        
        text_content = f"""
        Hi {to_name},
        
        {inviter_name} has invited you to join the trip: {trip_name}
        
        Click the link below to view the trip details and accept the invitation:
        {invitation_url}
        
        This invitation was sent by Surfr - Plan fast. Travel smart. Powered by AI.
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
        
        html_content = f"""
        <!DOCTYPE html>
        <html>
        <head>
            <style>
                body {{ font-family: Arial, sans-serif; line-height: 1.6; color: #333; }}
                .container {{ max-width: 600px; margin: 0 auto; padding: 20px; }}
                .header {{ background-color: #FF9800; color: white; padding: 20px; text-align: center; }}
                .content {{ padding: 20px; background-color: #f9f9f9; }}
                .button {{ display: inline-block; padding: 12px 24px; background-color: #FF9800; 
                          color: white; text-decoration: none; border-radius: 4px; margin: 20px 0; }}
                .footer {{ padding: 20px; text-align: center; font-size: 12px; color: #777; }}
            </style>
        </head>
        <body>
            <div class="container">
                <div class="header">
                    <h1>Questionnaire Reminder</h1>
                </div>
                <div class="content">
                    <h2>Hi {to_name},</h2>
                    <p>This is a friendly reminder to complete your travel questionnaire for: <strong>{trip_name}</strong></p>
                    <p>Your preferences help us create the perfect itinerary for everyone!</p>
                    <p style="text-align: center;">
                        <a href="{questionnaire_url}" class="button">Complete Questionnaire</a>
                    </p>
                </div>
                <div class="footer">
                    <p>Surfr &mdash; Plan fast. Travel smart. Powered by AI.</p>
                </div>
            </div>
        </body>
        </html>
        """
        
        text_content = f"""
        Hi {to_name},
        
        This is a friendly reminder to complete your travel questionnaire for: {trip_name}
        
        Your preferences help us create the perfect itinerary for everyone!
        
        Complete the questionnaire here: {questionnaire_url}
        
        Surfr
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
        
        subject = "Reset Your Password - Surfr"
        
        html_content = f"""
        <!DOCTYPE html>
        <html>
        <head>
            <style>
                body {{ font-family: Arial, sans-serif; line-height: 1.6; color: #333; }}
                .container {{ max-width: 600px; margin: 0 auto; padding: 20px; }}
                .header {{ background-color: #2196F3; color: white; padding: 20px; text-align: center; }}
                .content {{ padding: 20px; background-color: #f9f9f9; }}
                .button {{ display: inline-block; padding: 12px 24px; background-color: #2196F3; 
                          color: white; text-decoration: none; border-radius: 4px; margin: 20px 0; }}
                .footer {{ padding: 20px; text-align: center; font-size: 12px; color: #777; }}
                .warning {{ color: #f44336; }}
            </style>
        </head>
        <body>
            <div class="container">
                <div class="header">
                    <h1>Password Reset Request</h1>
                </div>
                <div class="content">
                    <h2>Hi {to_name},</h2>
                    <p>We received a request to reset your password for your Surfr account.</p>
                    <p>Click the button below to reset your password:</p>
                    <p style="text-align: center;">
                        <a href="{reset_url}" class="button">Reset Password</a>
                    </p>
                    <p class="warning">This link will expire in 1 hour.</p>
                    <p>If you didn't request a password reset, please ignore this email or contact support if you have concerns.</p>
                </div>
                <div class="footer">
                    <p>Surfr &mdash; Plan fast. Travel smart. Powered by AI.</p>
                </div>
            </div>
        </body>
        </html>
        """
        
        text_content = f"""
        Hi {to_name},
        
        We received a request to reset your password for your Surfr account.
        
        Click the link below to reset your password:
        {reset_url}
        
        This link will expire in 1 hour.
        
        If you didn't request a password reset, please ignore this email or contact support if you have concerns.
        
        Surfr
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

        subject = "Verify Your Email - Surfr"

        html_content = f"""
        <!DOCTYPE html>
        <html>
        <head>
            <style>
                body {{ font-family: Arial, sans-serif; line-height: 1.6; color: #333; }}
                .container {{ max-width: 600px; margin: 0 auto; padding: 20px; }}
                .header {{ background-color: #22c55e; color: white; padding: 20px; text-align: center; }}
                .content {{ padding: 20px; background-color: #f9f9f9; }}
                .button {{ display: inline-block; padding: 12px 24px; background-color: #22c55e;
                          color: white; text-decoration: none; border-radius: 4px; margin: 20px 0; }}
                .footer {{ padding: 20px; text-align: center; font-size: 12px; color: #777; }}
            </style>
        </head>
        <body>
            <div class="container">
                <div class="header">
                    <h1>Verify Your Email</h1>
                </div>
                <div class="content">
                    <h2>Hi {to_name},</h2>
                    <p>Please verify your email address to secure your Surfr account and unlock all features.</p>
                    <p style="text-align: center;">
                        <a href="{verify_url}" class="button">Verify Email</a>
                    </p>
                    <p>This verification link expires in 24 hours.</p>
                </div>
                <div class="footer">
                    <p>Surfr &mdash; Plan fast. Travel smart. Powered by AI.</p>
                </div>
            </div>
        </body>
        </html>
        """

        text_content = f"""
        Hi {to_name},

        Please verify your email address for your Surfr account.

        Verify here: {verify_url}

        This link expires in 24 hours.

        Surfr
        """

        return self._send_email(to_email, subject, html_content, text_content)


# Create singleton instance
email_service = EmailService()

