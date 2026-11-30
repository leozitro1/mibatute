import { Share, SquarePlus, EllipsisVertical, Check, ArrowRight } from 'lucide-react';

export default function InstallStepIllustration({platform, step}) {
  const ios = platform === 'ios';
  const labels = ios ? ['El botón Compartir de Safari resaltado', 'La opción Agregar a Inicio resaltada en Compartir', 'La confirmación Agregar con el nombre MiBatute'] : ['Los tres puntos del menú de Chrome resaltados', 'La opción de instalación resaltada en el menú', 'La confirmación Instalar con el nombre MiBatute'];
  return <svg className="install-step-illustration" viewBox="0 0 320 168" role="img" aria-label={`Ilustración: ${labels[step]}`}>
    <rect width="320" height="168" rx="12" fill="#f0f5eb" />
    {step === 0 ? <>
      <rect x="73" y="10" width="174" height="148" rx="15" fill="#fff" stroke="#b7c8ae" strokeWidth="2" />
      <rect x="84" y="22" width="151" height="23" rx="7" fill="#f0f3ed" />
      <text x="94" y="37" fontSize="10" fill="#50604b">mibatute.com</text>
      <image href="/logo.png" x="139" y="61" width="42" height="42" />
      <text x="160" y="119" textAnchor="middle" fontSize="12" fontWeight="600" fill="#2d5a27">MiBatute</text>
      {ios ? <><path d="M84 130H236" stroke="#e0e8da" /><rect x="140" y="130" width="39" height="25" rx="6" fill="#fff1ce" stroke="#b98a27" /><Share x="149" y="133" width="20" height="20" color="#805b16" /><ArrowRight x="98" y="132" width="27" height="22" color="#b98a27" /></> : <><rect x="211" y="19" width="28" height="30" rx="7" fill="#fff1ce" stroke="#b98a27" /><EllipsisVertical x="215" y="23" width="20" height="22" color="#805b16" /><ArrowRight x="256" y="24" width="28" height="22" color="#b98a27" transform="rotate(180 270 35)" /></>}
    </> : step === 1 ? <>
      <rect x="72" y="16" width="184" height="138" rx="12" fill="#fff" stroke="#b7c8ae" strokeWidth="2" />
      <text x="87" y="39" fontSize="12" fontWeight="600" fill="#344a39">{ios ? 'Compartir' : 'Menú de Chrome'}</text>
      <path d="M87 55H230M87 68H207M87 81H222" stroke="#e0e6dc" strokeWidth="4" strokeLinecap="round" />
      <rect x="82" y="94" width="164" height="39" rx="8" fill="#eaf3e3" stroke="#6d9259" strokeWidth="1.5" />
      <SquarePlus x="91" y="104" width="19" height="19" color="#2d5a27" />
      <text x="118" y="111" fontSize="10" fontWeight="600" fill="#2d5a27">{ios ? 'Agregar a Inicio' : 'Instalar y crear'}</text>
      {!ios && <text x="118" y="124" fontSize="10" fill="#2d5a27">acceso directo</text>}
      <ArrowRight x="38" y="102" width="28" height="24" color="#b98a27" />
    </> : <>
      <rect x="72" y="16" width="184" height="138" rx="12" fill="#fff" stroke="#b7c8ae" strokeWidth="2" />
      <image href="/logo.png" x="91" y="33" width="34" height="34" />
      <text x="135" y="47" fontSize="13" fontWeight="600" fill="#253d2e">MiBatute</text>
      <text x="135" y="62" fontSize="9" fill="#68766c">mibatute.com</text>
      {ios ? <><text x="88" y="91" fontSize="10" fill="#50604b">Abrir como app web</text><rect x="215" y="80" width="26" height="15" rx="8" fill="#547d3f" /><circle cx="233" cy="87.5" r="5.5" fill="#fff" /></> : <text x="88" y="91" fontSize="10" fill="#50604b">Agregar a tu pantalla de inicio</text>}
      <rect x="87" y="108" width="153" height="30" rx="7" fill="#2d5a27" />
      <Check x="116" y="115" width="16" height="16" color="#fff" /><text x="142" y="127" fontSize="11" fontWeight="600" fill="#fff">{ios ? 'Agregar' : 'Instalar'}</text>
      <ArrowRight x="263" y="110" width="26" height="23" color="#b98a27" transform="rotate(180 276 121.5)" />
    </>}
  </svg>;
}
