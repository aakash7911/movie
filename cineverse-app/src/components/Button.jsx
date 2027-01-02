export default function Button({ primary, className = '', ...props }) {
  const tone = primary ? 'bg-accent hover:bg-[#ff1a25]' : 'bg-white/10 backdrop-blur hover:bg-white/20';
  return <button type="button" className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition active:scale-95 ${tone} ${className}`} {...props} />;
}
