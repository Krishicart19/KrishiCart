import 'reflect-metadata';
import { env } from './env';
import { DataSource } from 'typeorm';
import { Category } from '../entities/Category';
import { Product } from '../entities/Product';
import { CartItem } from '../entities/CartItem';
import { User } from '../entities/User';
import { Admin } from '../entities/Admin';
import { ProductImage } from '../entities/ProductImage';
import { Order } from '../entities/Order';
import { OrderItem } from '../entities/OrderItem';
import { Promotion } from '../entities/Promotion';
import { PasswordReset } from '../entities/PasswordReset';
import { Review } from '../entities/Review';
import { LoginCode } from '../entities/LoginCode';
import { VehicleType } from '../entities/VehicleType';
import { Driver } from '../entities/Driver';
import { Trip } from '../entities/Trip';
import { Place } from '../entities/Place';
import { RouteStop } from '../entities/RouteStop';
import { CreateTables1726600000000 } from '../migrations/1726600000000-CreateTables';
import { SeedData1726600000001 } from '../migrations/1726600000001-SeedData';
import { CreateUsersTable1726600000002 } from '../migrations/1726600000002-CreateUsersTable';
import { CreateAdminTables1726600000003 } from '../migrations/1726600000003-CreateAdminTables';
import { AddDiscountColumn1726600000004 } from '../migrations/1726600000004-AddDiscountColumn';
import { AddImageUrlColumns1726600000005 } from '../migrations/1726600000005-AddImageUrlColumns';
import { AddSizesColumn1726600000006 } from '../migrations/1726600000006-AddSizesColumn';
import { CreateOrdersTables1726600000007 } from '../migrations/1726600000007-CreateOrdersTables';
import { AddCategoryParent1726600000008 } from '../migrations/1726600000008-AddCategoryParent';
import { CreatePromotions1726600000009 } from '../migrations/1726600000009-CreatePromotions';
import { AddBottomAdTiles1726600000010 } from '../migrations/1726600000010-AddBottomAdTiles';
import { AddMoreAdTiles1726600000011 } from '../migrations/1726600000011-AddMoreAdTiles';
import { AddOfferTiles1726600000012 } from '../migrations/1726600000012-AddOfferTiles';
import { UniqueMobileNumber1726600000013 } from '../migrations/1726600000013-UniqueMobileNumber';
import { AddTokenVersion1726600000014 } from '../migrations/1726600000014-AddTokenVersion';
import { CreatePasswordResets1726600000015 } from '../migrations/1726600000015-CreatePasswordResets';
import { CreateReviews1726600000016 } from '../migrations/1726600000016-CreateReviews';
import { AddOrderCoupon1726600000017 } from '../migrations/1726600000017-AddOrderCoupon';
import { AddReferrals1726600000018 } from '../migrations/1726600000018-AddReferrals';
import { CreateLoginCodes1726600000019 } from '../migrations/1726600000019-CreateLoginCodes';
import { AddCctvAndAppliances1726600000020 } from '../migrations/1726600000020-AddCctvAndAppliances';
import { AddKitchenSinks1726600000021 } from '../migrations/1726600000021-AddKitchenSinks';
import { NewCategoryTree1726600000022 } from '../migrations/1726600000022-NewCategoryTree';
import { AddCategorySortOrder1726600000023 } from '../migrations/1726600000023-AddCategorySortOrder';
import { ReplaceFarmAds1726600000024 } from '../migrations/1726600000024-ReplaceFarmAds';
import { CreateDriversAndVehicleTypes1726600000025 } from '../migrations/1726600000025-CreateDriversAndVehicleTypes';
import { CreateTrips1726600000026 } from '../migrations/1726600000026-CreateTrips';
import { AddOrderVehicle1726600000027 } from '../migrations/1726600000027-AddOrderVehicle';
import { AddRoutesAndPlaces1726600000028 } from '../migrations/1726600000028-AddRoutesAndPlaces';
import { AddBrandSpecsAndCategories1726600000029 } from '../migrations/1726600000029-AddBrandSpecsAndCategories';

export const AppDataSource = new DataSource({
  type: 'postgres',
  host: env.db.host,
  port: env.db.port,
  username: env.db.user,
  password: env.db.password,
  database: env.db.name,
  synchronize: false,
  logging: process.env.NODE_ENV === 'development',
  entities: [Category, Product, CartItem, User, Admin, ProductImage, Order, OrderItem, Promotion, PasswordReset, Review, LoginCode, VehicleType, Driver, Trip, Place, RouteStop],
  migrations: [CreateTables1726600000000, SeedData1726600000001, CreateUsersTable1726600000002, CreateAdminTables1726600000003, AddDiscountColumn1726600000004, AddImageUrlColumns1726600000005, AddSizesColumn1726600000006, CreateOrdersTables1726600000007, AddCategoryParent1726600000008, CreatePromotions1726600000009, AddBottomAdTiles1726600000010, AddMoreAdTiles1726600000011, AddOfferTiles1726600000012, UniqueMobileNumber1726600000013, AddTokenVersion1726600000014, CreatePasswordResets1726600000015, CreateReviews1726600000016, AddOrderCoupon1726600000017, AddReferrals1726600000018, CreateLoginCodes1726600000019, AddCctvAndAppliances1726600000020, AddKitchenSinks1726600000021, NewCategoryTree1726600000022, AddCategorySortOrder1726600000023, ReplaceFarmAds1726600000024, CreateDriversAndVehicleTypes1726600000025, CreateTrips1726600000026, AddOrderVehicle1726600000027, AddRoutesAndPlaces1726600000028, AddBrandSpecsAndCategories1726600000029],
  migrationsTableName: 'typeorm_migrations',
});

export const initializeDatabase = async (): Promise<void> => {
  try {
    await AppDataSource.initialize();
    console.log('Database connected successfully');
  } catch (error) {
    console.error('Database connection failed:', error);
    throw error;
  }
};
