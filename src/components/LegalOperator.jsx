import { PUBLIC_OPERATOR as operator } from '../legal/publicOperator.js';
import ContactButton from './ContactButton.jsx';

export default function LegalOperator() {
  return <section id="responsable" className="legal-operator" aria-labelledby="legal-operator-title">
    <h2 id="legal-operator-title" className="mb-3 text-[15px] font-semibold text-[#2d4935]">Responsable de Mercaremate</h2>
    <p>{operator.name} opera y administra Mercaremate y es responsable del tratamiento de datos personales de la operación actual de la plataforma.</p>
    <dl className="mb-3">
      <div><dt>Razón social</dt><dd>{operator.name}</dd></div>
      <div><dt>Nombre comercial</dt><dd>{operator.brand}</dd></div>
      <div><dt>NIT</dt><dd>{operator.nit}</dd></div>
      <div><dt>Matrícula mercantil</dt><dd>{operator.commercialRegistration}</dd></div>
      <div><dt>Registro mercantil</dt><dd>{operator.registry}</dd></div>
      <div><dt>Fecha de constitución</dt><dd>{operator.incorporationDate}</dd></div>
      <div><dt>Domicilio</dt><dd>{operator.domicile}</dd></div>
      <div><dt>Representante legal</dt><dd>{operator.legalRepresentative}</dd></div>
      <div><dt>Actividad principal</dt><dd>{operator.economicActivity}</dd></div>
      <div><dt>Correo de atención y protección de datos</dt><dd><a href={`mailto:${operator.email}`}>{operator.email}</a></dd></div>
    </dl>
    <ContactButton subject="Solicitud de información del responsable de Mercaremate"
      className="min-h-11 rounded-lg bg-forest-green px-4 text-sm font-semibold text-white">
      Contactar al responsable
    </ContactButton>
  </section>;
}
