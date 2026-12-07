import { PUBLIC_OPERATOR } from '../legal/publicOperator.js';
import ContactButton from './ContactButton.jsx';

export default function LegalOperator() {
  return <section id="responsable" className="legal-operator" aria-labelledby="legal-operator-title">
    <h2 id="legal-operator-title" className="mb-3 text-[15px] font-semibold text-[#2d4935]">Responsable de Mercaremate</h2>
    <dl className="mb-3">
      <div><dt>Nombre</dt><dd>{PUBLIC_OPERATOR.name}</dd></div>
      <div><dt>Domicilio</dt><dd>{PUBLIC_OPERATOR.domicile}</dd></div>
      <div><dt>Dirección de contacto</dt><dd>{PUBLIC_OPERATOR.address}</dd></div>
      <div><dt>Teléfono</dt><dd>{PUBLIC_OPERATOR.phone}</dd></div>
      <div><dt>Correo de atención y protección de datos</dt><dd>{PUBLIC_OPERATOR.email}</dd></div>
    </dl>
    <ContactButton subject="Solicitud de información del responsable de Mercaremate"
      className="min-h-11 rounded-lg bg-forest-green px-4 text-sm font-semibold text-white">
      Contactar al responsable
    </ContactButton>
  </section>;
}
