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
                body {{ font-family: 'Segoe UI', Arial, sans-serif; line-height: 1.6; color: #2e1e12; background-color: #faf6ee; margin: 0; padding: 0; }}
                .container {{ max-width: 600px; margin: 0 auto; padding: 40px 20px; }}
                .header {{ background-color: #2e1e12; border-radius: 24px 24px 0 0; padding: 32px 24px; text-align: center; }}
                .brand {{ font-size: 26px; font-weight: 700; color: #ffffff; font-family: Georgia, serif; letter-spacing: 0.5px; }}
                .brand span {{ font-weight: 300; font-family: sans-serif; opacity: 0.9; }}
                .content {{ background-color: #ffffff; border: 1px solid #e2dcd0; border-top: none; padding: 40px 32px; }}
                h2 {{ color: #2e1e12; font-family: Georgia, serif; font-weight: 600; margin-top: 0; }}
                p {{ color: #5a4f43; font-size: 15px; }}
                .trip-name {{ color: #c05c38; font-weight: 600; }}
                .button-container {{ text-align: center; margin: 24px 0; }}
                .button {{ display: inline-block; padding: 14px 32px; background-color: #c05c38; color: #ffffff !important; text-decoration: none; border-radius: 9999px; font-weight: 600; font-size: 14px; letter-spacing: 0.5px; box-shadow: 0 4px 12px rgba(192, 92, 56, 0.15); }}
                .link-box {{ background-color: #faf6ee; border: 1px solid #e2dcd0; border-radius: 12px; padding: 16px; word-break: break-all; font-size: 13px; color: #7a6e60; margin-top: 16px; }}
                .footer {{ background-color: #faf6ee; border: 1px solid #e2dcd0; border-top: none; border-radius: 0 0 24px 24px; padding: 24px; text-align: center; font-size: 12px; color: #7a6e60; }}
                .footer p {{ color: #7a6e60; margin: 4px 0; }}
            </style>
        </head>
        <body>
            <div class="container">
                <div class="header">
                    <div class="brand">Wandr<span>AI</span></div>
                    <p style="color: rgba(255, 255, 255, 0.7); margin: 6px 0 0; font-size: 13px; letter-spacing: 1px;">Plan less. Wander more.</p>
                </div>
                <div class="content">
                    <h2>Hi {to_name},</h2>
                    <p><strong style="color: #2e1e12;">{inviter_name}</strong> has invited you to join the trip: <span class="trip-name">{trip_name}</span></p>
                    <p>Click the button below to view the trip details and accept the invitation:</p>
                    <div class="button-container">
                        <a href="{invitation_url}" class="button">View &amp; Accept Invitation</a>
                    </div>
                    <p style="font-size: 13px; margin-top: 32px;">Or copy and paste this link into your browser:</p>
                    <div class="link-box">{invitation_url}</div>
                </div>
                <div class="footer">
                    <p>This invitation was sent by WandrAI &mdash; Plan less. Wander more.</p>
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
        
        html_content = f"""
        <!DOCTYPE html>
        <html>
        <head>
            <style>
                body {{ font-family: 'Segoe UI', Arial, sans-serif; line-height: 1.6; color: #2e1e12; background-color: #faf6ee; margin: 0; padding: 0; }}
                .container {{ max-width: 600px; margin: 0 auto; padding: 40px 20px; }}
                .header {{ background-color: #2e1e12; border-radius: 24px 24px 0 0; padding: 32px 24px; text-align: center; }}
                .brand {{ font-size: 26px; font-weight: 700; color: #ffffff; font-family: Georgia, serif; letter-spacing: 0.5px; }}
                .brand span {{ font-weight: 300; font-family: sans-serif; opacity: 0.9; }}
                .content {{ background-color: #ffffff; border: 1px solid #e2dcd0; border-top: none; padding: 40px 32px; }}
                h2 {{ color: #2e1e12; font-family: Georgia, serif; font-weight: 600; margin-top: 0; }}
                p {{ color: #5a4f43; font-size: 15px; }}
                .trip-name {{ color: #c05c38; font-weight: 600; }}
                .button-container {{ text-align: center; margin: 24px 0; }}
                .button {{ display: inline-block; padding: 14px 32px; background-color: #c05c38; color: #ffffff !important; text-decoration: none; border-radius: 9999px; font-weight: 600; font-size: 14px; letter-spacing: 0.5px; box-shadow: 0 4px 12px rgba(192, 92, 56, 0.15); }}
                .footer {{ background-color: #faf6ee; border: 1px solid #e2dcd0; border-top: none; border-radius: 0 0 24px 24px; padding: 24px; text-align: center; font-size: 12px; color: #7a6e60; }}
                .footer p {{ color: #7a6e60; margin: 4px 0; }}
            </style>
        </head>
        <body>
            <div class="container">
                <div class="header">
                    <div class="brand">Wandr<span>AI</span></div>
                    <p style="color: rgba(255, 255, 255, 0.7); margin: 6px 0 0; font-size: 13px; letter-spacing: 1px;">Plan less. Wander more.</p>
                </div>
                <div class="content">
                    <h2>Hi {to_name},</h2>
                    <p>This is a friendly reminder to complete your travel questionnaire for: <strong class="trip-name">{trip_name}</strong></p>
                    <p>Your preferences help us create the perfect itinerary for everyone!</p>
                    <div class="button-container">
                        <a href="{questionnaire_url}" class="button">Complete Questionnaire</a>
                    </div>
                </div>
                <div class="footer">
                    <p>WandrAI &mdash; Plan less. Wander more.</p>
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
        
        html_content = f"""
        <!DOCTYPE html>
        <html>
        <head>
            <style>
                body {{ font-family: 'Segoe UI', Arial, sans-serif; line-height: 1.6; color: #2e1e12; background-color: #faf6ee; margin: 0; padding: 0; }}
                .container {{ max-width: 600px; margin: 0 auto; padding: 40px 20px; }}
                .header {{ background-color: #2e1e12; border-radius: 24px 24px 0 0; padding: 32px 24px; text-align: center; }}
                .brand {{ font-size: 26px; font-weight: 700; color: #ffffff; font-family: Georgia, serif; letter-spacing: 0.5px; }}
                .brand span {{ font-weight: 300; font-family: sans-serif; opacity: 0.9; }}
                .content {{ background-color: #ffffff; border: 1px solid #e2dcd0; border-top: none; padding: 40px 32px; }}
                h2 {{ color: #2e1e12; font-family: Georgia, serif; font-weight: 600; margin-top: 0; }}
                p {{ color: #5a4f43; font-size: 15px; }}
                .button-container {{ text-align: center; margin: 24px 0; }}
                .button {{ display: inline-block; padding: 14px 32px; background-color: #c05c38; color: #ffffff !important; text-decoration: none; border-radius: 9999px; font-weight: 600; font-size: 14px; letter-spacing: 0.5px; box-shadow: 0 4px 12px rgba(192, 92, 56, 0.15); }}
                .warning {{ color: #b91c1c; font-weight: 600; font-size: 14px; }}
                .footer {{ background-color: #faf6ee; border: 1px solid #e2dcd0; border-top: none; border-radius: 0 0 24px 24px; padding: 24px; text-align: center; font-size: 12px; color: #7a6e60; }}
                .footer p {{ color: #7a6e60; margin: 4px 0; }}
            </style>
        </head>
        <body>
            <div class="container">
                <div class="header">
                    <div class="brand">Wandr<span>AI</span></div>
                    <p style="color: rgba(255, 255, 255, 0.7); margin: 6px 0 0; font-size: 13px; letter-spacing: 1px;">Plan less. Wander more.</p>
                </div>
                <div class="content">
                    <h2>Hi {to_name},</h2>
                    <p>We received a request to reset your password for your WandrAI account.</p>
                    <p>Click the button below to reset your password:</p>
                    <div class="button-container">
                        <a href="{reset_url}" class="button">Reset Password</a>
                    </div>
                    <p class="warning">This link will expire in 1 hour.</p>
                    <p>If you didn't request a password reset, please ignore this email or contact support if you have concerns.</p>
                </div>
                <div class="footer">
                    <p>WandrAI &mdash; Plan less. Wander more.</p>
                </div>
            </div>
        </body>
        </html>
        """
        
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

        html_content = f"""
        <!DOCTYPE html>
        <html>
        <head>
            <style>
                body {{ font-family: 'Segoe UI', Arial, sans-serif; line-height: 1.6; color: #2e1e12; background-color: #faf6ee; margin: 0; padding: 0; }}
                .container {{ max-width: 600px; margin: 0 auto; padding: 40px 20px; }}
                .header {{ background-color: #2e1e12; border-radius: 24px 24px 0 0; padding: 32px 24px; text-align: center; }}
                .brand {{ font-size: 26px; font-weight: 700; color: #ffffff; font-family: Georgia, serif; letter-spacing: 0.5px; }}
                .brand span {{ font-weight: 300; font-family: sans-serif; opacity: 0.9; }}
                .content {{ background-color: #ffffff; border: 1px solid #e2dcd0; border-top: none; padding: 40px 32px; }}
                h2 {{ color: #2e1e12; font-family: Georgia, serif; font-weight: 600; margin-top: 0; }}
                p {{ color: #5a4f43; font-size: 15px; }}
                .button-container {{ text-align: center; margin: 24px 0; }}
                .button {{ display: inline-block; padding: 14px 32px; background-color: #c05c38; color: #ffffff !important; text-decoration: none; border-radius: 9999px; font-weight: 600; font-size: 14px; letter-spacing: 0.5px; box-shadow: 0 4px 12px rgba(192, 92, 56, 0.15); }}
                .footer {{ background-color: #faf6ee; border: 1px solid #e2dcd0; border-top: none; border-radius: 0 0 24px 24px; padding: 24px; text-align: center; font-size: 12px; color: #7a6e60; }}
                .footer p {{ color: #7a6e60; margin: 4px 0; }}
            </style>
        </head>
        <body>
            <div class="container">
                <div class="header">
                    <div class="brand">Wandr<span>AI</span></div>
                    <p style="color: rgba(255, 255, 255, 0.7); margin: 6px 0 0; font-size: 13px; letter-spacing: 1px;">Plan less. Wander more.</p>
                </div>
                <div class="content">
                    <h2>Hi {to_name},</h2>
                    <p>Please verify your email address to secure your WandrAI account and unlock all features.</p>
                    <div class="button-container">
                        <a href="{verify_url}" class="button">Verify Email</a>
                    </div>
                    <p>This verification link expires in 24 hours.</p>
                </div>
                <div class="footer">
                    <p>WandrAI &mdash; Plan less. Wander more.</p>
                </div>
            </div>
        </body>
        </html>
        """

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

