// Gera arquivos de teste para o OCR sem depender de arquivos binários no repositório.
const { createCanvas } = require('@napi-rs/canvas');

// Imagem com texto preto em fundo branco, como uma foto/escaneamento limpo.
function imagemComTexto(linhas, formato = 'png') {
 const largura = 1400, altura = 120 + linhas.length * 70;
 const canvas = createCanvas(largura, altura);
 const ctx = canvas.getContext('2d');
 ctx.fillStyle = '#ffffff';
 ctx.fillRect(0, 0, largura, altura);
 ctx.fillStyle = '#000000';
 ctx.font = '44px sans-serif';
 linhas.forEach((linha, i) => ctx.fillText(linha, 60, 100 + i * 70));
 return canvas.toBuffer(formato === 'jpeg' ? 'image/jpeg' : 'image/png');
}

// Monta um PDF mínimo a partir dos objetos, calculando a tabela xref.
function montarPdf(objetos) {
 const partes = [Buffer.from('%PDF-1.4\n')];
 const offsets = [];
 let tamanho = partes[0].length;
 objetos.forEach((objeto, i) => {
  offsets.push(tamanho);
  const corpo = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`), ...[].concat(objeto).map(p => Buffer.isBuffer(p) ? p : Buffer.from(p, 'latin1')), Buffer.from('\nendobj\n')]);
  partes.push(corpo);
  tamanho += corpo.length;
 });
 const xref = [`xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n`, ...offsets.map(o => `${String(o).padStart(10, '0')} 00000 n \n`)].join('');
 partes.push(Buffer.from(`${xref}trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${tamanho}\n%%EOF\n`));
 return Buffer.concat(partes);
}

function escaparPdf(texto) {
 return texto.replace(/[\\()]/g, c => '\\' + c);
}

// PDF "digital": o texto está na camada de texto e não precisa de OCR.
function pdfComTexto(paginas) {
 const objetos = ['<< /Type /Catalog /Pages 2 0 R >>', null, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'];
 const kids = [];
 for (const linhas of paginas) {
  const conteudo = 'BT /F1 14 Tf 72 740 Td ' + linhas.map(l => `(${escaparPdf(l)}) Tj 0 -22 Td`).join(' ') + ' ET';
  objetos.push(`<< /Length ${Buffer.byteLength(conteudo, 'latin1')} >>\nstream\n${conteudo}\nendstream`);
  const idConteudo = objetos.length;
  objetos.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${idConteudo} 0 R >>`);
  kids.push(`${objetos.length} 0 R`);
 }
 objetos[1] = `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${kids.length} >>`;
 return montarPdf(objetos);
}

// PDF "escaneado": a página é só uma imagem JPEG, sem camada de texto.
function pdfEscaneado(linhas) {
 const jpeg = imagemComTexto(linhas, 'jpeg');
 const { width, height } = require('image-size').imageSize(jpeg);
 const larguraPt = 612, alturaPt = Math.round(612 * height / width);
 const conteudo = `q ${larguraPt} 0 0 ${alturaPt} 0 0 cm /Im1 Do Q`;
 return montarPdf([
  '<< /Type /Catalog /Pages 2 0 R >>',
  '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
  `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${larguraPt} ${alturaPt}] /Resources << /XObject << /Im1 4 0 R >> >> /Contents 5 0 R >>`,
  [`<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`, jpeg, '\nendstream'],
  `<< /Length ${conteudo.length} >>\nstream\n${conteudo}\nendstream`
 ]);
}

module.exports = { imagemComTexto, pdfComTexto, pdfEscaneado };
