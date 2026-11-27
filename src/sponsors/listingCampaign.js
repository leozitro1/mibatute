const normalize=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();

export function listingCampaignMatches(campaign,search='') {
  const words=normalize(search).split(/\s+/).filter(Boolean);
  const text=normalize([campaign.texto,campaign.descripcion,campaign.brand,campaign.ad_city,campaign.ad_locality].join(' '));
  return words.every(word=>text.includes(word));
}

export function listingCampaignCard(campaign) {
  return {id:campaign.id,title:campaign.texto,description:campaign.descripcion,brand:campaign.brand,
    city:campaign.ad_city,locality:campaign.ad_locality,image:campaign.imagen_url,price:campaign.price,link:campaign.enlace};
}

export function sponsorPlacementLabel(placement) {
  return {hero:'Banner principal',footer:'Menú lateral',listing:'Lista de productos'}[placement]||placement;
}
