import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { ArrowUpRight, X } from 'lucide-react';
import type { Language } from '../domain/intake';

export function BrandMark({ className = '' }: { className?: string }) {
  return <svg className={className} viewBox="0 0 40 40" fill="none" aria-hidden="true"><rect width="40" height="40" rx="13" fill="currentColor" /><path d="M16 8h8v8h8v8h-8v8h-8v-8H8v-8h8z" fill="#D5EDA3" /></svg>;
}
export function Button({ children, variant = 'primary', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger' }) {
  return <button className={`button button-${variant} ${className}`} {...props}>{children}</button>;
}
export function Modal({ title, children, onClose, lang }: { title: string; children: ReactNode; onClose: () => void; lang: Language }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const dialog = ref.current; dialog?.showModal(); return () => dialog?.close(); }, []);
  return <dialog ref={ref} className="modal" aria-labelledby="modal-title" onCancel={e => { e.preventDefault(); onClose(); }}>
    <div className="modal-heading"><h2 id="modal-title">{title}</h2><button className="icon-button" aria-label={lang === 'ru' ? 'Закрыть' : 'Жабу'} onClick={onClose}><X size={20} aria-hidden="true" /></button></div>
    {children}
  </dialog>;
}
export function ArrowLink({ href, children }: { href: string; children: ReactNode }) {
  return <a className="text-link" href={href}>{children}<ArrowUpRight size={17} aria-hidden="true" /></a>;
}
export function FolderIllustration() {
  return <div className="folder-illustration" aria-hidden="true">
    <svg viewBox="0 0 340 275" fill="none">
      <ellipse cx="174" cy="244" rx="131" ry="12" fill="#ABC5AF" opacity=".2" />
      <path d="M51 90a15 15 0 0 1 15-15h58l17 20h126a15 15 0 0 1 15 15v120H51z" fill="#8DB39A" />
      <g transform="rotate(-8 171 140)"><rect x="91" y="33" width="158" height="189" rx="12" fill="#F8FAF5" /><rect x="110" y="53" width="30" height="30" rx="9" fill="#E4EDDF" /><path d="M121 61h8v7h7v7h-7v7h-8v-7h-7v-7h7z" fill="#4F775E" /><rect x="151" y="60" width="72" height="6" rx="3" fill="#A0B5A6" /><rect x="151" y="73" width="47" height="4" rx="2" fill="#D4DFD2" /><path d="M111 104h116M111 122h95M111 140h109M111 158h77" stroke="#D2DFD1" strokeWidth="5" strokeLinecap="round" /></g>
      <path d="M45 126a13 13 0 0 1 13-12h82l17 18h124a13 13 0 0 1 13 15l-14 84a12 12 0 0 1-12 10H65a12 12 0 0 1-12-11z" fill="#377656" />
      <path d="M45 126a13 13 0 0 1 13-12h82l17 18h124a13 13 0 0 1 13 15" stroke="#56896A" strokeWidth="2" />
      <rect x="76" y="160" width="70" height="28" rx="7" fill="#D5EDA3" /><path d="M87 174h8m-4-4v8M103 171h31m-31 6h19" stroke="#356046" strokeWidth="2" strokeLinecap="round" />
      <circle cx="268" cy="76" r="25" fill="#D5EDA3" /><path d="m257 76 7 7 14-15" stroke="#315E43" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M61 41v15M54 48h14M310 179v12M304 185h12" stroke="#6F9475" strokeWidth="2" strokeLinecap="round" />
    </svg>
  </div>;
}
