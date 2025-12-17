"""
Email Service for sending emails (invitations, notifications, etc.)
"""

import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from typing import List, Optional
import os
from dotenv import load_dotenv
from utils.logging_config import logger

load_dotenv()

SMTP_HOST = os.getenv("SMTP_HOST", "smtp.gmail.com")
SMTP_PORT = int(os.getenv("SMTP_PORT", "587"))
SMTP_USERNAME = os.getenv("SMTP_USERNAME") or os.getenv("SMTP_USER", "")
SMTP_PASSWORD = os.getenv("SMTP_PASSWORD", "")
SMTP_FROM_EMAIL = os.getenv("SMTP_FROM_EMAIL") or os.getenv("SMTP_FROM") or SMTP_USERNAME
SMTP_FROM_NAME = os.getenv("SMTP_FROM_NAME", "Travel Planner")
FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:3001")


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
                body {{ font-family: Arial, sans-serif; line-height: 1.6; color: #333; }}
                .container {{ max-width: 600px; margin: 0 auto; padding: 20px; }}
                .header {{ background-color: #4CAF50; color: white; padding: 20px; text-align: center; }}
                .content {{ padding: 20px; background-color: #f9f9f9; }}
                .button {{ display: inline-block; padding: 12px 24px; background-color: #4CAF50; 
                          color: white; text-decoration: none; border-radius: 4px; margin: 20px 0; }}
                .footer {{ padding: 20px; text-align: center; font-size: 12px; color: #777; }}
            </style>
        </head>
        <body>
            <div class="container">
                <div class="header">
                    <h1>Trip Invitation</h1>
                </div>
                <div class="content">
                    <h2>Hi {to_name},</h2>
                    <p>{inviter_name} has invited you to join the trip: <strong>{trip_name}</strong></p>
                    <p>Click the button below to view the trip details and accept the invitation:</p>
                    <p style="text-align: center;">
                        <a href="{invitation_url}" class="button">View Invitation</a>
                    </p>
                    <p>Or copy and paste this link into your browser:</p>
                    <p style="word-break: break-all;">{invitation_url}</p>
                </div>
                <div class="footer">
                    <p>This invitation was sent by Travel Planner</p>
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
        
        This invitation was sent by Travel Planner.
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
                    <p>Travel Planner</p>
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
        
        Travel Planner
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
        
        subject = "Reset Your Password - Travel Planner"
        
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
                    <p>We received a request to reset your password for your Travel Planner account.</p>
                    <p>Click the button below to reset your password:</p>
                    <p style="text-align: center;">
                        <a href="{reset_url}" class="button">Reset Password</a>
                    </p>
                    <p class="warning">This link will expire in 1 hour.</p>
                    <p>If you didn't request a password reset, please ignore this email or contact support if you have concerns.</p>
                </div>
                <div class="footer">
                    <p>Travel Planner</p>
                </div>
            </div>
        </body>
        </html>
        """
        
        text_content = f"""
        Hi {to_name},
        
        We received a request to reset your password for your Travel Planner account.
        
        Click the link below to reset your password:
        {reset_url}
        
        This link will expire in 1 hour.
        
        If you didn't request a password reset, please ignore this email or contact support if you have concerns.
        
        Travel Planner
        """
        
        return self._send_email(to_email, subject, html_content, text_content)


# Create singleton instance
email_service = EmailService()
