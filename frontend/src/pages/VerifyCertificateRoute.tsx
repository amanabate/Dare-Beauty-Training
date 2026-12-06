import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { AlertTriangle, BadgeCheck, Loader2, ShieldX } from 'lucide-react';
import { usePageTitle } from '@/utils/usePageTitle';
import { verifyCertificate, type VerifyResult } from '@/data/certificatesApi';
import { formatLongDate } from '@/utils/certificatePdf';
import { instituteInfo } from '@/data/instituteData';

/**
 * /verify/certificate/:token — what the QR code on a certificate opens. Anyone (an employer, for
 * example) can confirm the certificate is genuine. Only a valid certificate shows the holder and
 * program; a revoked, replaced or unknown one is clearly shown as not valid.
 */
export function VerifyCertificateRoute() {
  usePageTitle('Certificate verification | Dare Beauty Institute');
  const { token = '' } = useParams();
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [error, setError] = useState('');

  const load = () => {
    setError('');
    setResult(null);
    verifyCertificate(token).then(setResult).catch(e => setError(e instanceof Error ? e.message : 'The certificate could not be checked.'));
  };
  useEffect(load, [token]);

  return (
    <main className="min-h-screen bg-[var(--bg-base)] text-[var(--text-primary)] flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-[var(--bg-panel)] border border-[var(--border-default)] rounded-lg shadow-[var(--shadow-card)] overflow-hidden">
        <div className="flex items-center gap-3 p-5 border-b border-[var(--border-default)]">
          <img src="/images/dareLogo.jpeg" alt="" className="w-11 h-11 rounded-full" />
          <div>
            <h1 className="text-lg font-bold font-serif">Certificate verification</h1>
            <p className="text-xs text-[var(--text-secondary)]">{instituteInfo.nameEn}</p>
          </div>
        </div>

        <div className="p-5 space-y-4">
          {error ? (
            <div className="space-y-4">
              <div className="flex items-start gap-2 p-3 rounded-md border border-amber-500/40 bg-amber-500/10 text-sm">
                <AlertTriangle className="w-4 h-4 text-warning shrink-0 mt-0.5" /> <span>{error}</span>
              </div>
              <button onClick={load} className="w-full py-2.5 rounded-md bg-gold text-black font-bold text-sm hover:brightness-110">Try again</button>
            </div>
          ) : !result ? (
            <p className="text-sm text-[var(--text-secondary)] flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Checking the certificate…</p>
          ) : result.status === 'valid' ? (
            <>
              <div className="flex items-start gap-3 p-4 rounded-md border border-emerald-500/40 bg-emerald-500/10">
                <BadgeCheck className="w-7 h-7 text-success shrink-0" />
                <div>
                  <p className="font-bold text-success">Valid certificate</p>
                  <p className="text-xs text-[var(--text-secondary)]">This certificate was issued by {instituteInfo.nameShort} and is valid.</p>
                </div>
              </div>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2.5 text-sm">
                <dt className="text-[var(--text-muted)]">Awarded to</dt>
                <dd className="font-bold font-serif text-base">{result.certificate.holderName}</dd>
                <dt className="text-[var(--text-muted)]">Program</dt>
                <dd className="font-semibold">{result.certificate.programName}</dd>
                {result.certificate.programDuration && (<><dt className="text-[var(--text-muted)]">Duration</dt><dd>{result.certificate.programDuration}</dd></>)}
                {result.certificate.grade && (<><dt className="text-[var(--text-muted)]">Grade</dt><dd>{result.certificate.grade}</dd></>)}
                <dt className="text-[var(--text-muted)]">Completed</dt>
                <dd>{formatLongDate(result.certificate.completionDate)}</dd>
                <dt className="text-[var(--text-muted)]">Issued</dt>
                <dd>{formatLongDate(result.certificate.issuedAt)}</dd>
                <dt className="text-[var(--text-muted)]">Certificate No.</dt>
                <dd className="font-mono font-bold">{result.certificate.number}</dd>
              </dl>
              <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                Check that the name and certificate number above match the paper certificate exactly. If they differ, the certificate has been altered.
              </p>
            </>
          ) : (
            <>
              <div className="flex items-start gap-3 p-4 rounded-md border border-red-500/40 bg-red-500/10">
                <ShieldX className="w-7 h-7 text-danger shrink-0" />
                <div>
                  <p className="font-bold text-danger">Not a valid certificate</p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {result.status === 'not_found'
                      ? 'No certificate issued by the institute matches this code.'
                      : result.status === 'replaced'
                        ? `Certificate ${result.certificate.number} has been replaced by a newer certificate and is no longer valid.`
                        : `Certificate ${result.certificate.number} was revoked${result.certificate.revokedAt ? ` on ${formatLongDate(result.certificate.revokedAt)}` : ''} and is no longer valid.`}
                  </p>
                </div>
              </div>
              <p className="text-[11px] text-[var(--text-muted)]">
                Questions? Contact the institute: {instituteInfo.phonePrimary} · {instituteInfo.email}
              </p>
            </>
          )}
        </div>

        <div className="px-5 py-3 border-t border-[var(--border-default)] text-center">
          <Link to="/" className="text-xs text-gold-ink hover:underline">{instituteInfo.nameShort}</Link>
        </div>
      </div>
    </main>
  );
}
