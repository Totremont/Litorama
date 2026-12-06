import fs from 'fs';
import path from 'path';

const pages = ['about', 'privacy', 'terms'].reduce<Record<string, string>>((acc, name) => {
    acc[name] = fs.readFileSync(path.join(__dirname, '..', '..', 'public', `${name}.html`), 'utf8');
    return acc;
}, {});

describe('páginas legales', () => {
    it.each(['about', 'privacy', 'terms'])('%s menciona al responsable solo en la sección de contacto', (name) => {
        const html = pages[name];
        const contactIndex = html.indexOf('id="contact-title"');
        const nameIndex = html.indexOf('Ezequiel Izaguirre');
        expect(contactIndex).toBeGreaterThan(-1);
        expect(nameIndex).toBeGreaterThan(contactIndex);
        expect(html.indexOf('Ezequiel Izaguirre', nameIndex + 1)).toBe(-1);
    });

    it.each(['about', 'privacy', 'terms'])('%s incluye el mailto de contacto', (name) => {
        expect(pages[name]).toContain('mailto:standalonedev@gmail.com');
    });

    it.each(['about', 'privacy', 'terms'])('%s incluye la fecha de última actualización', (name) => {
        expect(pages[name]).toContain('Última actualización: <time datetime="2026-10-25">25 de octubre de 2026</time>');
    });

    it('terms usa el título Términos y condiciones', () => {
        expect(pages.terms).toContain('<title>Términos y condiciones — Litorama</title>');
        expect(pages.terms).toContain('<h1>Términos y condiciones</h1>');
    });

    it.each(['about', 'privacy', 'terms'])('%s no usa la etiqueta Términos de servicio', (name) => {
        expect(pages[name]).not.toContain('Términos de servicio');
    });

    it.each(['about', 'privacy', 'terms'])('%s no enlaza al repositorio ni carga scripts externos', (name) => {
        expect(pages[name]).not.toMatch(/github/i);
        expect(pages[name]).not.toMatch(/<script/i);
    });

    it.each(['about', 'privacy', 'terms'])('%s no enlaza a sí misma en la barra de navegación', (name) => {
        const html = pages[name];
        const nav = html.match(/<nav>([\s\S]*?)<\/nav>/)![1];
        expect(nav).not.toContain(`href="${name}.html"`);
        expect(nav).toContain('href="./"');
    });

    it.each(['about', 'privacy', 'terms'])('%s mantiene la navegación legal completa', (name) => {
        const html = pages[name];
        const nav = html.match(/<nav>([\s\S]*?)<\/nav>/)![1];
        const others = ['about', 'privacy', 'terms'].filter(p => p !== name);
        for (const other of others) {
            expect(nav).toContain(`href="${other}.html"`);
        }
        expect((html.match(/<a /g) || []).length).toBeGreaterThan(2);
    });

    it.each(['about', 'privacy', 'terms'])('%s solo enlaza recursos públicos válidos', (name) => {
        const hrefs = [...pages[name].matchAll(/href="([^"]+)"/g)].map(m => m[1]);
        const allowed = new Set(['./', 'about.html', 'privacy.html', 'terms.html', 'legal.css', 'mailto:standalonedev@gmail.com']);
        expect(hrefs.length).toBeGreaterThan(0);
        for (const href of hrefs) {
            expect(allowed.has(href)).toBe(true);
        }
    });

    it('privacy describe proveedores por rol, sin marcas ni productos', () => {
        const privacy = pages.privacy;
        expect(privacy).not.toMatch(/Appwrite|Firebase|FCM|MapTiler|OpenStreetMap|(?<!@)\bGmail\b|\bDrive\b|Google Photos|Android/i);
        expect(privacy).toContain('proveedores externos de autenticación');
        expect(privacy).toContain('almacenamiento de datos y archivos');
        expect(privacy).toContain('dirección IP');
        expect(privacy).toContain('no solicitamos ni accedemos a otros datos o servicios asociados a tu cuenta');
    });
});

describe('legal.css', () => {
    const css = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'legal.css'), 'utf8');

    it('alinea la marca con el contenido: header sin padding horizontal y nav con padding', () => {
        const header = css.match(/\.site-header\s*\{[^}]*\}/)![0];
        const nav = css.match(/\.site-header nav\s*\{[^}]*\}/)![0];
        const main = css.match(/main\s*\{[^}]*\}/)![0];
        expect(header).toContain('padding: 1rem 0');
        expect(nav).toContain('padding: 0 1rem');
        expect(nav).toContain('max-width: 44rem');
        expect(nav).toContain('margin: 0 auto');
        expect(main).toContain('max-width: 44rem');
        expect(main).toContain('padding: 2rem 1rem 3rem');
    });
});
