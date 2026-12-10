import React, { useState } from 'react';
import { FoodCategory } from '../types';
import { FoodIcon } from './FoodIcon';

interface FoodPhotoProps {
  photoUrl: string | null;
  alt: string;
  fallbackFoodId?: string;
  fallbackCategory?: FoodCategory;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-9 h-9 rounded-lg',
  md: 'w-11 h-11 rounded-xl',
  lg: 'w-14 h-14 rounded-xl',
};

export const FoodPhoto: React.FC<FoodPhotoProps> = ({
  photoUrl,
  alt,
  fallbackFoodId,
  fallbackCategory,
  size = 'md',
  className = '',
}) => {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showImage = Boolean(photoUrl && failedUrl !== photoUrl);

  if (!showImage) {
    return (
      <FoodIcon
        foodId={fallbackFoodId}
        category={fallbackCategory}
        size={size === 'sm' ? 'sm' : size === 'lg' ? 'lg' : 'md'}
      />
    );
  }

  return (
    <div
      className={`${SIZE_CLASSES[size]} overflow-hidden bg-[#EAECEF] shrink-0 border border-[#E2E8F0] ${className}`}
    >
      <img
        src={photoUrl!}
        alt={alt}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailedUrl(photoUrl)}
        className="w-full h-full object-cover"
      />
    </div>
  );
};
