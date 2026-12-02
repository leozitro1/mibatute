import { ChevronDown } from 'lucide-react';

export default function RescueLimits({donacionLimit}) {
  if(!donacionLimit)return null;
  return <details className="profile-rescue-limits" aria-label="Cupos y solicitudes">
    <summary>
      <span className="profile-rescue-limits-heading"><strong>Cupos y solicitudes</strong>
        <span className="profile-rescue-limits-counts">
          {donacionLimit&&<span>Donaciones: {donacionLimit.pending} de 3 pendientes</span>}
        </span>
      </span>
      <ChevronDown size={18} className="profile-rescue-limits-chevron" aria-hidden="true" />
    </summary>
    <div className="profile-rescue-limits-content">
      {donacionLimit&&<section aria-label="Solicitudes de donación">
        <h3>Donaciones</h3>
        <p><strong>{donacionLimit.pending}/3 solicitudes pendientes</strong>. Dos postulaciones gratuitas cada 24 horas.</p>
        {donacionLimit.pending>=3&&<p className="font-semibold text-amber-800">Espera una decisión o cancela una solicitud antes de enviar otra.</p>}
        <p>{donacionLimit.freeAvailable?`${donacionLimit.freeRemaining ?? 1} postulaciones gratuitas disponibles.`:`Próxima gratuita: ${new Date(donacionLimit.nextFreeAt).toLocaleString('es-CO',{timeZone:'America/Bogota'})}.`}</p>
        <p>Las adicionales retienen 1 crédito al solicitar desde el artículo. Si no eres elegido se devuelve; cancelar voluntariamente no lo devuelve.</p>
      </section>}
    </div>
  </details>;
}
