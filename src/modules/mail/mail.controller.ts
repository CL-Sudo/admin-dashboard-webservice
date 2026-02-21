import { Controller, Post, Body } from '@nestjs/common';
import { MailService } from './mail.service';

@Controller('mail')
export class MailController {
  constructor(private readonly mail: MailService) {}

  @Post('test')
  async test(@Body() body: { to: string }) {
    await this.mail.send({
      to: body.to,
      subject: 'Mailtrap test',
      text: 'If you can read this, Nodemailer is working.',
    });
    return { ok: true };
  }
}
