import React from 'react';
import { FoodCategory } from '../types';

interface FoodIconProps {
  foodId?: string;
  category?: FoodCategory;
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES = {
  sm: 'w-9 h-9 rounded-xl',
  md: 'w-11 h-11 rounded-2xl',
  lg: 'w-13 h-13 rounded-2xl',
};

const ICON_SIZE = {
  sm: 'w-5 h-5',
  md: 'w-6 h-6',
  lg: 'w-7 h-7',
};

function getBgTint(foodId?: string, category?: FoodCategory): string {
  switch (foodId) {
    case 'carrot':
    case 'sweet_potato':
    case 'pumpkin':
    case 'peach':
    case 'mango':
    case 'apricot':
    case 'orange':
    case 'papaya':
    case 'nectarine':
    case 'mandarin':
    case 'melon':
    case 'red_lentils':
    case 'rapeseed_oil':
      return 'bg-[#FFF3E6]';
    case 'zucchini':
    case 'broccoli':
    case 'peas':
    case 'spinach':
    case 'avocado':
    case 'pear':
    case 'kohlrabi':
    case 'fennel':
    case 'green_beans':
    case 'leek':
    case 'asparagus':
    case 'brussels_sprouts':
    case 'white_cabbage':
    case 'cucumber':
    case 'kiwi':
    case 'green_lentils':
    case 'olive_oil':
    case 'parsley':
    case 'basil':
    case 'dill':
    case 'oregano':
      return 'bg-[#ECF5EE]';
    case 'apple':
    case 'salmon':
    case 'beef':
    case 'lamb':
    case 'pork':
    case 'veal':
    case 'bell_pepper':
    case 'tomato':
    case 'strawberry':
    case 'raspberry':
    case 'watermelon':
    case 'cherries':
    case 'pomegranate':
    case 'kidney_beans':
    case 'trout':
      return 'bg-[#FDECEC]';
    case 'potato':
    case 'parsnip':
    case 'cauliflower':
    case 'celeriac':
    case 'onion':
    case 'garlic':
    case 'mushrooms':
    case 'banana':
    case 'pineapple':
    case 'oats':
    case 'millet':
    case 'wheat':
    case 'spelt':
    case 'semolina':
    case 'barley':
    case 'rye':
    case 'buckwheat':
    case 'quinoa':
    case 'couscous':
    case 'polenta':
    case 'bulgur':
    case 'bread':
    case 'rice':
    case 'pasta':
    case 'egg':
    case 'chicken':
    case 'turkey':
    case 'chickpeas':
    case 'white_beans':
    case 'soybeans':
    case 'butter':
    case 'mustard':
    case 'veg_broth_unsalted':
      return 'bg-[#FBF6E6]';
    case 'yogurt':
    case 'milk_porridge':
    case 'cream_cheese':
    case 'ricotta':
    case 'cottage_cheese':
    case 'mild_cheese':
    case 'pollock':
    case 'cod':
    case 'mackerel':
    case 'sardines':
    case 'hake':
      return 'bg-[#EDF4FA]';
    case 'blueberries':
    case 'plum':
    case 'aubergine':
    case 'beetroot':
    case 'red_cabbage':
    case 'grapes':
    case 'blackberries':
    case 'black_beans':
      return 'bg-[#F1EFFA]';
    case 'peanut':
    case 'sesame':
    case 'tahini':
    case 'soy':
    case 'tree_nuts':
    case 'almond':
    case 'hazelnut':
    case 'cashew':
    case 'walnut':
    case 'cinnamon':
      return 'bg-[#F7EFE6]';
    default:
      if (category === 'Vegetables') return 'bg-[#ECF5EE]';
      if (category === 'Fruits') return 'bg-[#FFF3E6]';
      if (category === 'Meat') return 'bg-[#FDECEC]';
      if (category === 'Fish') return 'bg-[#EDF4FA]';
      if (category === 'Legumes') return 'bg-[#F7EFE6]';
      if (category === 'Dairy') return 'bg-[#EDF4FA]';
      if (category === 'Oils, Herbs & Ingredients') return 'bg-[#ECF5EE]';
      return 'bg-[#F2EFE9]';
  }
}

export const FoodIcon: React.FC<FoodIconProps> = ({
  foodId,
  category,
  size = 'md',
}) => {
  const containerClass = `${SIZE_CLASSES[size]} ${getBgTint(foodId, category)} flex items-center justify-center shrink-0 border border-black/5`;
  const svgClass = ICON_SIZE[size];

  const renderSvg = () => {
    switch (foodId) {
      case 'carrot':
        return (
          <svg viewBox="0 0 24 24" fill="none" className={svgClass} aria-hidden="true">
            <path d="M15.5 5.5C17 4 19.5 4 20 4.5C20.5 5 20.5 7.5 19 9" stroke="#2F6B48" strokeWidth="1.8" strokeLinecap="round" />
            <path d="M14.5 6.5L17 3" stroke="#2F6B48" strokeWidth="1.8" strokeLinecap="round" />
            <path d="M16.5 7.5C18 9 16 12.5 12.5 16C9 19.5 5 21 4 20C3 19 4.5 15 8 11.5C11.5 8 15 6 16.5 7.5Z" fill="#EA7B2D" stroke="#B85314" strokeWidth="1.4" />
            <path d="M11 10.5L13 12.5M8.5 13.5L10 15" stroke="#B85314" strokeWidth="1.3" strokeLinecap="round" />
          </svg>
        );
      case 'zucchini':
      case 'cucumber':
        return (
          <svg viewBox="0 0 24 24" fill="none" className={svgClass} aria-hidden="true">
            <path d="M17.5 5.5L19.5 3.5" stroke="#3F6212" strokeWidth="2" strokeLinecap="round" />
            <rect x="4" y="9" width="16" height="7.5" rx="3.75" transform="rotate(-35 12 12.5)" fill={foodId === 'cucumber' ? '#5E9F4C' : '#4D8B47'} stroke="#2E5E2A" strokeWidth="1.4" />
            <path d="M8.5 14L14.5 9.8" stroke="#A6DB98" strokeWidth="1.3" strokeLinecap="round" />
          </svg>
        );
      case 'sweet_potato':
        return (
          <svg viewBox="0 0 24 24" fill="none" className={svgClass} aria-hidden="true">
            <path d="M5 15.5C3.8 13.8 5.2 10.2 8.8 7.8C12.4 5.4 16.8 5.5 18.8 7.8C20.6 9.8 18.8 13.6 15.2 16C11.6 18.4 6.6 17.8 5 15.5Z" fill="#D96B27" stroke="#9A3F10" strokeWidth="1.4" />
            <circle cx="10" cy="11.5" r="0.8" fill="#FCE7D2" />
            <circle cx="13.5" cy="10" r="0.8" fill="#FCE7D2" />
          </svg>
        );
      case 'potato':
      case 'celeriac':
      case 'onion':
      case 'garlic':
        return (
          <svg viewBox="0 0 24 24" fill="none" className={svgClass} aria-hidden="true">
            <path d="M5.5 14.5C4.2 11.8 6.2 8 10.2 6.8C14.2 5.6 18.5 7.5 19.2 10.8C19.9 14.1 17 17.2 12.8 17.6C8.6 18 6.5 16.6 5.5 14.5Z" fill={foodId === 'garlic' ? '#F5F0E6' : foodId === 'onion' ? '#E4B878' : '#D8B37C'} stroke="#8C6738" strokeWidth="1.4" />
            <circle cx="10" cy="10.5" r="0.7" fill="#8C6738" />
            <circle cx="14.5" cy="12.5" r="0.7" fill="#8C6738" />
          </svg>
        );
      case 'pumpkin':
        return (
          <svg viewBox="0 0 24 24" fill="none" className={svgClass} aria-hidden="true">
            <path d="M12 6.5V4C12 3.5 12.8 3 13.5 3.2" stroke="#3F6212" strokeWidth="1.8" strokeLinecap="round" />
            <ellipse cx="12" cy="13.5" rx="7.5" ry="6" fill="#EA7B2D" stroke="#B44D12" strokeWidth="1.4" />
            <ellipse cx="12" cy="13.5" rx="3.4" ry="6" fill="#F59445" stroke="#B44D12" strokeWidth="1.2" />
          </svg>
        );
      case 'broccoli':
      case 'brussels_sprouts':
        return (
          <svg viewBox="0 0 24 24" fill="none" className={svgClass} aria-hidden="true">
            <path d="M10.5 13L10 20H14L13.5 13" fill="#7FB56E" stroke="#3B6E31" strokeWidth="1.4" strokeLinejoin="round" />
            <circle cx="8.5" cy="10" r="3.4" fill="#4D8B47" stroke="#2E5E2A" strokeWidth="1.3" />
            <circle cx="15.5" cy="10" r="3.4" fill="#4D8B47" stroke="#2E5E2A" strokeWidth="1.3" />
            <circle cx="12" cy="7.5" r="3.8" fill="#589C51" stroke="#2E5E2A" strokeWidth="1.3" />
          </svg>
        );
      case 'cauliflower':
      case 'mushrooms':
        return (
          <svg viewBox="0 0 24 24" fill="none" className={svgClass} aria-hidden="true">
            <path d="M6.5 14C5.5 16.5 7.5 19.5 12 19.5C16.5 19.5 18.5 16.5 17.5 14" stroke={foodId === 'mushrooms' ? '#A6936B' : '#4D8B47'} strokeWidth="2.2" strokeLinecap="round" />
            <circle cx="8.8" cy="10.5" r="3.2" fill="#F4F1E8" stroke="#A39E90" strokeWidth="1.3" />
            <circle cx="15.2" cy="10.5" r="3.2" fill="#F4F1E8" stroke="#A39E90" strokeWidth="1.3" />
            <circle cx="12" cy="8.2" r="3.6" fill="#FAF8F2" stroke="#A39E90" strokeWidth="1.3" />
          </svg>
        );
      case 'parsnip':
      case 'asparagus':
      case 'leek':
        return (
          <svg viewBox="0 0 24 24" fill="none" className={svgClass} aria-hidden="true">
            <path d="M12 6V3.5M12 6L9.5 4M12 6L14.5 4" stroke="#3F6212" strokeWidth="1.6" strokeLinecap="round" />
            <path
              d="M8.5 8C8.5 6.8 10 6 12 6C14 6 15.5 6.8 15.5 8C15.5 11.5 13 18.5 12 20.5C11 18.5 8.5 11.5 8.5 8Z"
              fill={foodId === 'parsnip' ? '#EFE4C8' : '#7FB56E'}
              stroke={foodId === 'parsnip' ? '#A6936B' : '#2E5E2A'}
              strokeWidth="1.4"
            />
          </svg>
        );
      case 'peas':
      case 'green_beans':
        return (
          <svg viewBox="0 0 24 24" fill="none" className={svgClass} aria-hidden="true">
            <path d="M4.5 15.5C6.5 9 13 5 19.5 6.5C18 13 11.5 17.5 4.5 15.5Z" fill="#4D8B47" stroke="#2E5E2A" strokeWidth="1.4" />
            <circle cx="9" cy="13.2" r="1.7" fill="#9ED17B" stroke="#2E5E2A" strokeWidth="1" />
            <circle cx="12.5" cy="11.2" r="1.7" fill="#9ED17B" stroke="#2E5E2A" strokeWidth="1" />
            <circle cx="15.8" cy="9.2" r="1.5" fill="#9ED17B" stroke="#2E5E2A" strokeWidth="1" />
          </svg>
        );
      case 'spinach':
      case 'parsley':
      case 'basil':
      case 'dill':
      case 'oregano':
        return (
          <svg viewBox="0 0 24 24" fill="none" className={svgClass} aria-hidden="true">
            <path d="M12 19.5V9.5" stroke="#2E5E2A" strokeWidth="1.6" strokeLinecap="round" />
            <path d="M12 16.5C7 16.5 5.5 12 7 8C8.5 4.5 11.5 4 12 4C12.5 4 15.5 4.5 17 8C18.5 12 17 16.5 12 16.5Z" fill="#3D7A47" stroke="#234D2B" strokeWidth="1.4" />
            <path d="M12 13L9.5 10.5M12 11L14.5 8.5" stroke="#7CC485" strokeWidth="1.2" strokeLinecap="round" />
          </svg>
        );
      case 'kohlrabi':
      case 'fennel':
      case 'white_cabbage':
      case 'red_cabbage':
      case 'beetroot':
        return (
          <svg viewBox="0 0 24 24" fill="none" className={svgClass} aria-hidden="true">
            <path d="M9 7.5L7 4M12 7V3.5M15 7.5L17 4" stroke="#3F6212" strokeWidth="1.6" strokeLinecap="round" />
            <circle
              cx="12"
              cy="13.5"
              r="6"
              fill={
                foodId === 'beetroot'
                  ? '#9A2E5C'
                  : foodId === 'red_cabbage'
                  ? '#7C4391'
                  : '#C7DF9B'
              }
              stroke={foodId === 'beetroot' || foodId === 'red_cabbage' ? '#581D42' : '#537A34'}
              strokeWidth="1.4"
            />
          </svg>
        );
      case 'bell_pepper':
      case 'tomato':
      case 'apple':
      case 'strawberry':
      case 'pomegranate':
        return (
          <svg viewBox="0 0 24 24" fill="none" className={svgClass} aria-hidden="true">
            <path d="M12 6.5C12 4.8 13 3.5 14.5 3" stroke="#5C4033" strokeWidth="1.6" strokeLinecap="round" />
            <path d="M12.5 5.5C14.5 4 16.5 4.5 16.5 6C15 6.8 13.5 6.5 12.5 5.5Z" fill="#4D8B47" />
            <path d="M12 7.5C9.5 6.2 6 7.5 5.5 11.5C5 16 8.5 19.5 10.8 19.5C11.5 19.5 11.8 19 12 19C12.2 19 12.5 19.5 13.2 19.5C15.5 19.5 19 16 18.5 11.5C18 7.5 14.5 6.2 12 7.5Z" fill="#D94848" stroke="#962828" strokeWidth="1.4" />
          </svg>
        );
      case 'pear':
      case 'papaya':
      case 'kiwi':
        return (
          <svg viewBox="0 0 24 24" fill="none" className={svgClass} aria-hidden="true">
            <path d="M12 5V3" stroke="#5C4033" strokeWidth="1.7" strokeLinecap="round" />
            <path d="M12 5.5C10 5.5 9.2 7.5 9 9.5C8.6 11.5 6.5 12.8 6.5 15.5C6.5 18.2 9 19.8 12 19.8C15 19.8 17.5 18.2 17.5 15.5C17.5 12.8 15.4 11.5 15 9.5C14.8 7.5 14 5.5 12 5.5Z" fill={foodId === 'kiwi' ? '#8DB843' : foodId === 'papaya' ? '#F29B4B' : '#BFD65E'} stroke="#6B8224" strokeWidth="1.4" />
          </svg>
        );
      case 'banana':
      case 'pineapple':
        return (
          <svg viewBox="0 0 24 24" fill="none" className={svgClass} aria-hidden="true">
            <path d="M16.5 4.5L17.5 6C17.5 12.5 12.5 18 5.5 18.5C4.5 18.5 4 17.8 4.8 17C8.8 15.5 13.2 11.5 14.5 5.5L16.5 4.5Z" fill="#F2C94C" stroke="#A67E16" strokeWidth="1.4" strokeLinejoin="round" />
          </svg>
        );
      case 'avocado':
        return (
          <svg viewBox="0 0 24 24" fill="none" className={svgClass} aria-hidden="true">
            <path d="M12 4.5C9.5 4.5 8 7.5 7 11.5C6.2 15.2 8 19.5 12 19.5C16 19.5 17.8 15.2 17 11.5C16 7.5 14.5 4.5 12 4.5Z" fill="#9BCB65" stroke="#355E2A" strokeWidth="1.5" />
            <circle cx="12" cy="14" r="3" fill="#8C5832" stroke="#5C371C" strokeWidth="1.2" />
          </svg>
        );
      case 'peach':
      case 'mango':
      case 'apricot':
      case 'nectarine':
      case 'orange':
      case 'mandarin':
      case 'melon':
      case 'watermelon':
        return (
          <svg viewBox="0 0 24 24" fill="none" className={svgClass} aria-hidden="true">
            <path d="M12 6C13.5 4 16 4 16.5 5.5C14.8 6.5 13 6.5 12 6Z" fill="#4D8B47" />
            <path d="M12 7C9 6.5 6 8.5 6 12.5C6 16.5 9.5 19.5 12 19.5C14.5 19.5 18 16.5 18 12.5C18 8.5 15 6.5 12 7Z" fill={foodId === 'watermelon' ? '#E45B5B' : foodId === 'orange' || foodId === 'mandarin' ? '#F29A38' : '#F29B66'} stroke="#B85328" strokeWidth="1.4" />
            <path d="M12 7.5C11.2 10 11.2 14.5 12 19" stroke="#B85328" strokeWidth="1.2" strokeLinecap="round" />
          </svg>
        );
      case 'plum':
      case 'aubergine':
        return (
          <svg viewBox="0 0 24 24" fill="none" className={svgClass} aria-hidden="true">
            <path d="M12 5.5V3.5" stroke="#5C4033" strokeWidth="1.6" strokeLinecap="round" />
            <ellipse cx="12" cy="12.5" rx="6" ry="6.8" fill={foodId === 'aubergine' ? '#6B3E8E' : '#8253A8'} stroke="#532E73" strokeWidth="1.4" />
            <path d="M12 6.5C10.8 10 10.8 14.5 12 18.5" stroke="#532E73" strokeWidth="1.2" strokeLinecap="round" />
          </svg>
        );
      case 'blueberries':
      case 'blackberries':
      case 'grapes':
      case 'raspberry':
      case 'cherries':
        return (
          <svg viewBox="0 0 24 24" fill="none" className={svgClass} aria-hidden="true">
            <circle
              cx="9.5"
              cy="14"
              r="4.2"
              fill={
                foodId === 'raspberry' || foodId === 'cherries'
                  ? '#D6455D'
                  : foodId === 'grapes'
                  ? '#7D63B8'
                  : foodId === 'blackberries'
                  ? '#4B3A6B'
                  : '#4E66B8'
              }
              stroke="#2D3D7A"
              strokeWidth="1.3"
            />
            <circle
              cx="15"
              cy="13.5"
              r="4"
              fill={
                foodId === 'raspberry' || foodId === 'cherries'
                  ? '#E0576F'
                  : foodId === 'grapes'
                  ? '#8E75C9'
                  : foodId === 'blackberries'
                  ? '#5B497D'
                  : '#5D77CC'
              }
              stroke="#2D3D7A"
              strokeWidth="1.3"
            />
            <circle
              cx="12"
              cy="9"
              r="3.8"
              fill={
                foodId === 'raspberry' || foodId === 'cherries'
                  ? '#C43850'
                  : foodId === 'grapes'
                  ? '#6E55A6'
                  : foodId === 'blackberries'
                  ? '#3E2F59'
                  : '#4359A8'
              }
              stroke="#2D3D7A"
              strokeWidth="1.3"
            />
          </svg>
        );
      case 'beef':
      case 'lamb':
      case 'pork':
      case 'veal':
        return (
          <svg viewBox="0 0 24 24" fill="none" className={svgClass} aria-hidden="true">
            <path
              d="M5.5 12.5C5.5 8.5 9.5 6.5 14 7C17.8 7.5 19 10 18.5 13C18 16.5 14.5 18 10.5 17.5C7 17 5.5 15 5.5 12.5Z"
              fill={foodId === 'pork' || foodId === 'veal' ? '#D98686' : '#B84A4A'}
              stroke="#7A2828"
              strokeWidth="1.4"
            />
            <path d="M9 11.5C10.5 10.5 12.5 11.5 14 10.5" stroke="#F8D8D8" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        );
      case 'chicken':
      case 'turkey':
        return (
          <svg viewBox="0 0 24 24" fill="none" className={svgClass} aria-hidden="true">
            <path d="M6.5 14.5C5 12.5 5.8 8.8 9 7.2C12.2 5.6 16 6.8 17 9.5C18 12.2 15.8 15.5 12.5 16.5C10 17.2 7.5 16 6.5 14.5Z" fill="#DFAA74" stroke="#996433" strokeWidth="1.4" />
            <path d="M15.5 14L18.5 17" stroke="#996433" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        );
      case 'salmon':
      case 'pollock':
      case 'cod':
      case 'trout':
      case 'mackerel':
      case 'sardines':
      case 'hake':
        return (
          <svg viewBox="0 0 24 24" fill="none" className={svgClass} aria-hidden="true">
            <path
              d="M4 12C6.5 8.2 11.5 7 16 9.5L20 7.5V16.5L16 14.5C11.5 17 6.5 15.8 4 12Z"
              fill={foodId === 'salmon' || foodId === 'trout' ? '#E87A5D' : '#94B4CC'}
              stroke={foodId === 'salmon' || foodId === 'trout' ? '#A8462E' : '#4E6E88'}
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            <circle cx="8" cy="11.5" r="0.9" fill="#1E2421" />
          </svg>
        );
      case 'red_lentils':
      case 'green_lentils':
      case 'chickpeas':
      case 'white_beans':
      case 'kidney_beans':
      case 'black_beans':
      case 'soybeans':
        return (
          <svg viewBox="0 0 24 24" fill="none" className={svgClass} aria-hidden="true">
            <ellipse
              cx="9"
              cy="10"
              rx="3.4"
              ry="2.5"
              transform="rotate(-20 9 10)"
              fill={
                foodId === 'red_lentils'
                  ? '#D96B43'
                  : foodId === 'green_lentils'
                  ? '#7D9B5E'
                  : foodId === 'kidney_beans'
                  ? '#A63A3A'
                  : foodId === 'black_beans'
                  ? '#474B57'
                  : '#E3C376'
              }
              stroke="#5C4033"
              strokeWidth="1.2"
            />
            <ellipse
              cx="15"
              cy="14.2"
              rx="3.4"
              ry="2.5"
              transform="rotate(20 15 14.2)"
              fill={
                foodId === 'red_lentils'
                  ? '#EA8058'
                  : foodId === 'green_lentils'
                  ? '#8EAE6D'
                  : foodId === 'kidney_beans'
                  ? '#B84A4A'
                  : foodId === 'black_beans'
                  ? '#5B6070'
                  : '#EAD291'
              }
              stroke="#5C4033"
              strokeWidth="1.2"
            />
          </svg>
        );
      case 'oats':
      case 'millet':
      case 'wheat':
      case 'spelt':
      case 'semolina':
      case 'barley':
      case 'rye':
      case 'buckwheat':
      case 'quinoa':
      case 'couscous':
      case 'polenta':
      case 'bulgur':
      case 'rice':
      case 'pasta':
      case 'bread':
        return (
          <svg viewBox="0 0 24 24" fill="none" className={svgClass} aria-hidden="true">
            <path d="M12 19V5" stroke="#9C7B38" strokeWidth="1.6" strokeLinecap="round" />
            <ellipse cx="9.2" cy="8.5" rx="2.2" ry="1.2" transform="rotate(-35 9.2 8.5)" fill="#E3C376" stroke="#9C7B38" strokeWidth="1.1" />
            <ellipse cx="14.8" cy="8.5" rx="2.2" ry="1.2" transform="rotate(35 14.8 8.5)" fill="#E3C376" stroke="#9C7B38" strokeWidth="1.1" />
            <ellipse cx="9.2" cy="12.5" rx="2.2" ry="1.2" transform="rotate(-35 9.2 12.5)" fill="#E3C376" stroke="#9C7B38" strokeWidth="1.1" />
            <ellipse cx="14.8" cy="12.5" rx="2.2" ry="1.2" transform="rotate(35 14.8 12.5)" fill="#E3C376" stroke="#9C7B38" strokeWidth="1.1" />
          </svg>
        );
      case 'yogurt':
      case 'milk_porridge':
      case 'cream_cheese':
      case 'ricotta':
      case 'cottage_cheese':
      case 'mild_cheese':
      case 'butter':
        return (
          <svg viewBox="0 0 24 24" fill="none" className={svgClass} aria-hidden="true">
            <path
              d="M6.5 10.5H17.5C17.5 15 15.2 18.5 12 18.5C8.8 18.5 6.5 15 6.5 10.5Z"
              fill={foodId === 'mild_cheese' || foodId === 'butter' ? '#F8DF8A' : '#FFFFFF'}
              stroke="#4D7494"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <path d="M8.5 8C9.5 6.5 11.5 6.5 12.5 8" stroke="#4D7494" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
        );
      case 'egg':
        return (
          <svg viewBox="0 0 24 24" fill="none" className={svgClass} aria-hidden="true">
            <path d="M12 4.5C9 4.5 6.5 10.2 6.5 14C6.5 17.5 9 19.5 12 19.5C15 19.5 17.5 17.5 17.5 14C17.5 10.2 15 4.5 12 4.5Z" fill="#FFFDF7" stroke="#A68C69" strokeWidth="1.5" />
            <circle cx="12" cy="14" r="2.6" fill="#F2B830" />
          </svg>
        );
      case 'peanut':
      case 'tree_nuts':
      case 'almond':
      case 'hazelnut':
      case 'cashew':
      case 'walnut':
      case 'sesame':
      case 'tahini':
      case 'soy':
      case 'mustard':
        return (
          <svg viewBox="0 0 24 24" fill="none" className={svgClass} aria-hidden="true">
            <path
              d="M8.5 7.5C7 9 7.2 11 8.5 12C7.2 13.5 7.5 16 9.2 17.5C11 19 13.8 18.5 15.2 16.8C16.5 15.2 16 13.2 14.8 12.2C16 10.8 15.8 8.2 14 6.8C12.2 5.4 9.8 6 8.5 7.5Z"
              fill={foodId === 'mustard' ? '#E3B93B' : '#D4A66A'}
              stroke="#855C2B"
              strokeWidth="1.4"
            />
          </svg>
        );
      case 'rapeseed_oil':
      case 'olive_oil':
        return (
          <svg viewBox="0 0 24 24" fill="none" className={svgClass} aria-hidden="true">
            <path
              d="M12 4.5C12 4.5 7 10.5 7 14.5C7 17.3 9.2 19.5 12 19.5C14.8 19.5 17 17.3 17 14.5C17 10.5 12 4.5 12 4.5Z"
              fill={foodId === 'olive_oil' ? '#9AB84C' : '#F2C94C'}
              stroke="#7A6B22"
              strokeWidth="1.4"
            />
          </svg>
        );
      case 'cinnamon':
      case 'veg_broth_unsalted':
      default:
        return (
          <svg viewBox="0 0 24 24" fill="none" className={svgClass} aria-hidden="true">
            <path d="M5 11.5H19C19 15.6 15.9 18.5 12 18.5C8.1 18.5 5 15.6 5 11.5Z" fill="#2F5D50" fillOpacity="0.18" stroke="#2F5D50" strokeWidth="1.5" />
            <path d="M9 8.5L11 11.5" stroke="#2F5D50" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        );
    }
  };

  return <div className={containerClass}>{renderSvg()}</div>;
};
