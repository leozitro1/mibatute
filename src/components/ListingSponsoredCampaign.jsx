import { useRef } from 'react';
import LocalSponsoredCard from './LocalSponsoredCard.jsx';
import { listingCampaignCard } from '../sponsors/listingCampaign.js';
import { recordSponsorClick,useSponsorImpression } from '../sponsors/publicSponsors.js';

export default function ListingSponsoredCampaign({campaign}) {
  const root=useRef(null);
  useSponsorImpression(root,campaign.id,'listing');
  return <LocalSponsoredCard ad={listingCampaignCard(campaign)} cardRef={root} onVisit={()=>recordSponsorClick(campaign.id,'listing')} />;
}
