# Cierre local de la etapa 19B

## Persistencia

El encuadre se incluye en el INSERT de la operación existente de publicación. Se eliminó la escritura independiente al crear. Se conservan los controles comerciales y la idempotencia. Los clientes anteriores pueden omitir el campo.

La migración incremental es `20270204010000_stage19b_atomic_cover_frame.sql`, posterior a `20270204000000_stage19b_cover_frame.sql`. Se aplicó solo a PostgreSQL local.

La prueba transaccional local verificó creación, rechazo de encuadre inválido, reintento, edición, cambio de portada, restablecimiento y creación sin el campo. Se revirtieron todos sus datos. La prueba usa referencias locales y no sube archivos a ImageKit.

## Medición de WebP

Se procesaron las mismas imágenes con recorte cuadrado centrado de 800 px y con proporción original de hasta 1200 px. Se usó Pillow con WebP de calidad 82 como referencia local. El codificador del navegador puede producir otro peso.

| Imagen | Antes | Después | Variante 480 antes | Variante 480 después |
| --- | ---: | ---: | ---: | ---: |
| [Estación espacial](https://images.nasa.gov/details/0202487) | 99.430 B | 130.518 B | 47.184 B | 32.388 B |
| [Panorama de Marte](https://images.nasa.gov/details/PIA20284) | 83.928 B | 98.386 B | 43.258 B | 19.146 B |
| [Júpiter](https://images.nasa.gov/details/PIA22946) | 24.950 B | 51.722 B | 11.092 B | 11.086 B |
| Media | 69.436 B | 93.542 B | 33.845 B | 20.873 B |

El almacenamiento de una imagen aumenta un 34,7 % en esta muestra. Doce variantes de 480 px sumarían unos 245 KiB nuevos frente a 397 KiB anteriores. Las variantes se estimaron mediante redimensionamiento local y nueva codificación. No se midió transferencia real de nuevas fotos en ImageKit porque no se subieron archivos. La muestra pequeña no representa todos los productos.

## Orientación y revisión manual

Se generaron JPEG a partir de una fotografía real con orientaciones EXIF 1 a 8 y se comprobó su transposición local. Falta verificar la decodificación del navegador y la presentación autenticada. Los archivos de prueba están en `/private/tmp/mm19b-tools/exif-orientacion-1.jpg`, `exif-orientacion-6.jpg` y `exif-orientacion-8.jpg`.

1. Abrir [localhost](http://127.0.0.1:5174/) con una cuenta local. Crear una publicación con las fotos de prueba y comprobar que las orientaciones 6 y 8 se muestran giradas correctamente.
2. En la portada, desplazar, ampliar y encajar. Comparar la vista previa con la tarjeta después de publicar y recargar. Abrir la ficha y el visor para comprobar la foto completa.
3. En Mis publicaciones, editar el encuadre y guardar. Cambiar la foto principal con las flechas y comprobar que el encuadre se restablece. Repetir en una publicación antigua.
4. Repetir en una pantalla estrecha y una de escritorio. Confirmar que los indicadores siguen visibles y que no se vuelve a subir una foto al editar el encuadre.

AGENTS.md impide la navegación automatizada. No se realizó revisión visual autenticada. No se aplicaron migraciones remotas ni se hicieron commit, push o despliegue.
