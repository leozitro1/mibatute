# Etapa 3 de Mercaremate

Catálogo local para venta y donación de productos físicos. Las categorías y subcategorías conservan sus identificadores cuando cambia su nombre. La clave que usan los filtros se conserva para mantener enlaces y segmentaciones.

## Catálogo inicial

| Categoría | Subcategorías | Atributos iniciales |
| --- | --- | --- |
| Celulares y telefonía | Celulares · Teléfonos fijos · Accesorios de telefonía · Repuestos de celulares · Relojes inteligentes | Marca (texto) · Modelo (texto) · Almacenamiento (número · GB) · Memoria RAM (número · GB) |
| Computadores y accesorios | Portátiles · Computadores de escritorio · Monitores · Componentes de PC · Periféricos · Redes · Impresoras y escáneres | Marca (texto) · Procesador (texto) · Memoria RAM (número · GB) · Almacenamiento (número · GB) · Tarjeta gráfica (texto) |
| Electrónica, audio y video | Televisores · Parlantes · Audífonos · Equipos de sonido · Reproductores de video · Componentes electrónicos | Marca (texto) · Modelo (texto) · Conectividad (múltiple · Bluetooth, Wi-Fi, USB, HDMI) |
| Electrodomésticos | Neveras y congeladores · Lavadoras y secadoras · Estufas y hornos · Pequeños electrodomésticos · Climatización doméstica · Repuestos de electrodomésticos | Marca (texto) · Modelo (texto) · Capacidad (texto) · Voltaje (número · V) |
| Hogar, muebles y decoración | Muebles · Decoración · Colchones · Menaje · Iluminación · Organización · Ropa de cama y baño · Jardinería doméstica | Material (texto) · Dimensiones (texto) · Color (texto) |
| Ropa y accesorios | Ropa de mujer · Ropa de hombre · Ropa unisex · Uniformes · Bolsos y maletas · Joyería y relojes · Telas y confección | Marca (texto) · Talla (texto) · Género (selector · Mujer, Hombre, Unisex, Infantil) · Material (texto) |
| Calzado | Zapatos · Tenis · Botas · Sandalias · Calzado de seguridad | Marca (texto) · Talla (texto) · Género (selector · Mujer, Hombre, Unisex, Infantil) · Material (texto) |
| Belleza y cuidado personal | Cuidado facial · Cuidado capilar · Higiene personal · Maquillaje · Perfumería · Equipos de belleza | Marca (texto) · Contenido (texto) · Sellado (sí o no) |
| Repuestos y accesorios para vehículos | Motor y transmisión de automóviles · Frenos y suspensión de automóviles · Llantas y rines de automóviles · Iluminación y electricidad automotriz · Accesorios para automóviles · Herramientas automotrices | Marca del repuesto (texto) · Marca compatible (texto) · Modelo compatible (texto) · Año compatible (número) · Referencia del fabricante (texto) · Compatibilidad universal (sí o no) |
| Repuestos y accesorios para motocicletas | Motor y transmisión de motos · Frenos y suspensión de motos · Llantas y rines de motos · Electricidad de motos · Cascos para moto · Accesorios para motos | Marca del repuesto (texto) · Marca compatible (texto) · Modelo compatible (texto) · Año compatible (número) · Referencia del fabricante (texto) · Compatibilidad universal (sí o no) |
| Construcción y materiales | Materiales de obra · Madera para obra · Perfiles y metales · Sanitarios y baños · Plomería y grifería · Puertas y ventanas · Material eléctrico · Pisos y revestimientos · Pinturas y acabados | Material (texto) · Medidas (texto) |
| Herramientas | Herramientas manuales · Herramientas eléctricas · Herramientas neumáticas · Medición · Consumibles y accesorios de taller | Marca (texto) · Modelo (texto) · Potencia (número · W) · Voltaje (número · V) |
| Industria y maquinaria | Maquinaria industrial · Bombas y motores industriales · Compresores · Equipos de soldadura · Repuestos industriales · Seguridad industrial | Marca (texto) · Modelo (texto) · Potencia (número · W) · Voltaje (número · V) · Horas de uso (número · h) |
| Negocios e insumos comerciales | Vitrinas y exhibidores · Equipos de punto de venta · Dotación gastronómica · Empaques comerciales · Insumos para comercio | Marca (texto) · Modelo (texto) · Capacidad (texto) |
| Deportes y fitness | Equipos de gimnasio · Deportes de equipo · Camping · Natación · Patinaje · Protección deportiva | Marca (texto) · Talla (texto) |
| Ciclismo | Bicicletas convencionales · Repuestos de bicicleta · Accesorios de bicicleta · Indumentaria de ciclismo | Marca (texto) · Marco (texto) · Tamaño del rin (número · pulgadas) |
| Instrumentos musicales | Cuerdas · Teclados · Vientos · Percusión · Accesorios para instrumentos | Marca (texto) · Modelo (texto) |
| Videojuegos y consolas | Consolas · Juegos de video · Controles y periféricos de consolas · Repuestos de consolas | Plataforma (texto) · Formato (selector · Físico, Colección física) · Marca (texto) · Modelo (texto) |
| Infantil y bebés | Ropa infantil · Coches y sillas infantiles · Lactancia y alimentación · Muebles infantiles · Seguridad infantil | Marca (texto) · Edad recomendada (texto) |
| Juguetes y juegos | Juguetes infantiles · Juegos de mesa · Rompecabezas · Construcción y bloques · Juguetes didácticos | Marca (texto) · Edad recomendada (texto) |
| Mascotas y accesorios | Alimento para mascotas · Camas y refugios · Juguetes para mascotas · Transportadoras · Higiene y cuidado animal · Acuarios · Accesorios para mascotas | Tipo de mascota (texto) · Tamaño (texto) |
| Libros y educación | Literatura · Textos escolares · Libros técnicos · Material didáctico físico · Publicaciones periódicas | Autor (texto) · Editorial (texto) · Año de edición (número) |
| Arte y coleccionables | Obras de arte · Materiales de arte · Monedas y billetes · Sellos y postales · Figuras coleccionables · Antigüedades · Discos y vinilos | Material (texto) · Dimensiones (texto) |
| Fotografía y video | Cámaras · Lentes · Trípodes · Iluminación fotográfica · Accesorios de grabación | Marca (texto) · Modelo (texto) · Montura (texto) |
| Agricultura y equipos agropecuarios | Riego · Herramientas agrícolas · Equipos de cultivo · Equipos pecuarios · Repuestos agropecuarios · Insumos agrícolas | Marca (texto) · Modelo (texto) · Capacidad (texto) |
| Oficina y papelería | Papelería · Útiles escolares · Archivo · Insumos de impresión · Escritura | Marca (texto) · Presentación (texto) |
| Reciclaje y reutilización | Plásticos recuperados · Vidrio recuperado · Papel y cartón · Chatarra electrónica · Textiles recuperados · Caucho recuperado · Envases reutilizables · Materias primas recuperadas | Material (texto) · Peso (número · kg) |
| Otros productos | Otros productos físicos | Sin atributos iniciales |

La tabla describe la semilla inicial. La migración de ajustes modifica la herencia y las opciones de algunos atributos. Los atributos iniciales son opcionales. La condición comienza como obligatoria en todas las categorías y mantiene la escala de 1 a 10. El equipo puede cambiarla a opcional o no aplica. Desde Super Admin, una subcategoría puede personalizar o desactivar un atributo heredado. Los selectores que incluyen «Otra» admiten un valor personalizado opcional.

## Administración

- El perfil Super Admin puede crear, renombrar, ordenar, activar y desactivar categorías y subcategorías, asignar iconos y consultar sus conteos.
- La configuración de atributos admite texto, número, selector, varias opciones y sí o no. Cada atributo tiene orden, unidad y estado, y puede ser obligatorio.
- La reasignación se hace por ID de publicación y conserva la clasificación original. El registro de auditoría guarda los atributos previos. Las categorías pueden desactivarse para conservar sus publicaciones y claves históricas.
- Las escrituras pasan por el permiso `team` y la sesión de personal con segundo factor. La taxonomía activa se consulta por un RPC público de solo lectura.

## Migraciones locales

1. `2026-12-01-product-taxonomy-01-schema.sql` crea las tablas, relaciones, índices, políticas de acceso y administración.
2. `2026-12-01-product-taxonomy-02-seed.sql` carga las 28 categorías, 160 subcategorías y atributos.
3. `2026-12-01-product-taxonomy-03-writes.sql` conserva las clasificaciones originales, aplica el mapeo, identifica anuncios para revisión y añade controles a las escrituras y compatibilidad publicitaria.
4. `2026-12-01-product-taxonomy-04-refinements.sql` asigna especificaciones por subcategoría, añade selectores configurables y refuerza la validación de productos en el servidor.

El mapeo dejó 32 de 33 publicaciones clasificadas. «Casco Carolina Cruz» (`2358286a-c6c0-42d2-ab7d-9edbf0b3a285`) conserva la clasificación anterior «Deportes & Movilidad / Accesorios». No había una equivalencia unívoca porque ese nombre agrupaba accesorios de actividades distintas. Según la descripción, «Ciclismo / Accesorios de bicicleta» es una opción para la revisión manual.

El servidor verifica que la categoría y la subcategoría estén activas para publicar. También rechaza ofertas explícitas de servicios, inmuebles, arrendamientos, vehículos completos y animales vivos en el título o la descripción. Los textos ambiguos siguen requiriendo moderación.
## Archivos de implementación

| Área | Archivos |
| --- | --- |
| Catálogo y filtros | `src/MarketplaceApp.jsx`, `src/data/useProductTaxonomy.js`, `src/data/productIcons.js`, `src/components/CategoryIcon.jsx`, `src/components/MobileCatalogTools.jsx` |
| Publicación, edición y ficha | `src/data/productTaxonomy.js`, `src/components/ProductAttributeFields.jsx`, `src/components/ArticleFields.jsx`, `src/components/PublishModal.jsx`, `src/components/publicationSteps.js`, `src/components/EditArticleModal.jsx`, `src/components/editArticleData.js`, `src/components/ProductDetail.jsx`, `src/supabase/articleService.js` |
| Administración y publicidad | `src/pages/StaffConsole.jsx`, `src/staff/StaffProductTaxonomy.jsx`, `src/staff/StaffStatistics.jsx`, `src/staff/StaffSponsorTargeting.jsx`, `src/pages/AdvertisingPage.jsx` |
| Pruebas | `tests/product-taxonomy.test.js`, `scripts/check-sale-credits-local.mjs` |

## Verificación local

- En Supabase local se comprobó la creación, edición, desactivación y reactivación de categorías, sus permisos de administración y la reasignación de una publicación con conservación de su clasificación original.
- Se probaron atributos obligatorios y opcionales en altas y ediciones, restricción de vehículos completos, ventas de productos nuevos y usados, donación y compatibilidad de campañas con categorías antiguas.
- Se repitió la verificación comercial de la Etapa 2. Los datos de prueba se revirtieron.
- El formulario adaptable se comprobó mediante renderizado por terminal. La revisión visual interactiva en dispositivos queda pendiente.
- La compilación pasó y se aprobaron las 558 pruebas automatizadas. El lint global mantuvo los 48 errores y las 10 advertencias de la línea base, sin diagnósticos nuevos.
- La búsqueda del catálogo existente devolvió los anuncios vigentes al combinar su título, ciudad, categoría y subcategoría. La comprobación respetó el vencimiento de las publicaciones antiguas.

## Verificación de los ajustes finales

- La API local rechazó publicaciones con categorías o subcategorías inactivas, atributos fuera de su subcategoría y ofertas explícitas de servicios, inmuebles, arrendamientos, vehículos completos o animales vivos. Aceptó un accesorio para mascotas y las especificaciones válidas de un monitor.
- Se revisaron la publicación, la edición y la ficha del producto en escritorio y en vistas emuladas de iPhone y Android. El editor de Super Admin se revisó con datos de prueba y sus permisos y operaciones se verificaron por separado en Supabase local.
- La compilación pasó y las 560 pruebas automatizadas quedaron aprobadas.
