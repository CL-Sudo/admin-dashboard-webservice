import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer, { Transporter } from 'nodemailer';

type MailConfig = {
  from: string;
  host: string;
  port: number;
  user: string;
  pass: string;
  secure: boolean;
};

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: Transporter;
  private readonly from: string;

  constructor(private readonly config: ConfigService) {
    const mail = this.config.get<MailConfig>('mail');

    if (!mail?.host || !mail?.user || !mail?.pass) {
      // Fail fast so you don't “silently” not send emails
      throw new Error(
        'Mail config missing. Please set MAIL_HOST, MAIL_USER, MAIL_PASS in .env',
      );
    }

    this.from = mail.from;

    this.transporter = nodemailer.createTransport({
      host: mail.host,
      port: mail.port,
      secure: mail.secure, // usually false for 587
      auth: {
        user: mail.user,
        pass: mail.pass,
      },
    });
  }

  async verify(): Promise<void> {
    await this.transporter.verify();
    this.logger.log('Mail transporter verified');
  }

  async send(options: {
    to: string;
    subject: string;
    html?: string;
    text?: string;
  }): Promise<void> {
    await this.transporter.sendMail({
      from: this.from,
      to: options.to,
      subject: options.subject,
      text: options.text,
      html: options.html,
    });
  }
}
