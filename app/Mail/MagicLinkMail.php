<?php

namespace App\Mail;

use App\Services\Auth\MagicLinkBroker;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldBeEncrypted;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

/**
 * The email with the one-time sign-in link, as branded HTML (mail.layout) with
 * a plain-text alternative. The queued payload carries the plain token, so it
 * is encrypted while it waits in the queue.
 */
final class MagicLinkMail extends Mailable implements ShouldBeEncrypted, ShouldQueue
{
    use Queueable, SerializesModels;

    /**
     * @param  string  $url  absolute auth.consume link with the plain token
     */
    public function __construct(public string $url) {}

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: 'Link za prijavu na Voltis',
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'mail.magic-link',
            text: 'mail.magic-link-text',
            with: ['minutes' => MagicLinkBroker::TTL_MINUTES],
        );
    }
}
