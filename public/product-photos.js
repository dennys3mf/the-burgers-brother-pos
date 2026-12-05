// Fotos referenciales de la carta pública: una por producto, con licencia libre de Unsplash
// (https://unsplash.com/license: uso comercial permitido, sin atribución obligatoria).
// Son provisionales hasta tener fotos propias del local: para cambiar una, reemplaza
// public/fotos/carta/<id>-320.webp y <id>-800.webp (proporción 16:10) con el mismo nombre.
// El valor de cada id es la foto original en images.unsplash.com, para saber de dónde salió.
export const PRODUCT_PHOTO_SOURCES = Object.freeze({
  m1: 'photo-1613385258412-6825b29ae895',
  m2: 'photo-1551782450-17144efb9c50',
  m3: 'photo-1625683257212-116d74981941',
  m4: 'photo-1559962954-b92f15ab1b27',
  m5: 'photo-1595531172949-30922c28a240',
  m6: 'photo-1572802419224-296b0aeee0d9',
  m7: 'photo-1608039755401-742074f0548d',
  m8: 'photo-1645371958635-88dd6c8e1be7',
  m9: 'photo-1727280376746-b89107a5b0df',
  m10: 'photo-1567620832903-9fc6debc209f',
  m11: 'photo-1650939986300-ce9609921fa7',
  m12: 'photo-1642497394376-74bf7c38ab23',
  m13: 'photo-1790900617960-063c216012b7',
  m14: 'photo-1773620496679-170116547ce5',
  m15: 'photo-1585703900468-13c7a978ad86',
  m16: 'photo-1614398751058-eb2e0bf63e53',
  m17: 'photo-1652957392622-17e7c96f1369',
  m18: 'photo-1762284513216-5d378725b460',
  m19: 'photo-1655463485347-f3dd84fead5b',
  m20: 'photo-1700628947362-95fd5b9209e0',
  m21: 'photo-1762284513076-8a2885838afe',
  m22: 'photo-1767065627047-e9251244c3ad',
  m23: 'photo-1767065626352-99a6ff7548ba',
  m45: 'photo-1619719304580-c6f308e5315a',
  m27: 'photo-1788542026849-685dd8e93be2',
  m28: 'photo-1513558003720-343f3a99d97b',
  m29: 'photo-1654923064639-834d2bf32716',
  m30: 'photo-1572490122747-3968b75cc699',
  m44: 'photo-1501435544023-df4e0c503ae2',
  m31: 'photo-1598994420787-b97aac4aab15',
  m32: 'photo-1617728273800-1e615ab03037',
  m33: 'photo-1653542772393-71ffa417b1c4',
  m34: 'photo-1609345265499-2133bbeb6ce5',
  m35: 'photo-1782849205997-335c93fdc6c8',
  m36: 'photo-1746785011419-5d4742926e90',
  m37: 'photo-1638884872506-e9b8c2e1dbae',
  m38: 'photo-1629654613528-5d0a2e4166de',
  m39: 'photo-1778104959899-f83c733979e3',
  m40: 'photo-1674752722934-e9bcc59cb058',
  m41: 'photo-1498604214351-227898deb373',
});

export const PHOTO_WIDTHS = Object.freeze([320, 800]);

/** Foto de la carta pública para un producto, o null si no tiene (se usa la ilustración). */
export function productPhoto(productId) {
  if (!Object.prototype.hasOwnProperty.call(PRODUCT_PHOTO_SOURCES, productId)) return null;
  const base = `./fotos/carta/${productId}`;
  return {
    src: `${base}-800.webp`,
    srcset: PHOTO_WIDTHS.map(w => `${base}-${w}.webp ${w}w`).join(', ')
  };
}
