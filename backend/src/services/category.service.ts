import { AppDataSource } from '../config/database';
import { Category } from '../entities/Category';

const categoryRepository = () => AppDataSource.getRepository(Category);

export const CategoryService = {
  async findAll(): Promise<Category[]> {
    return categoryRepository().find({ order: { sortOrder: 'ASC', name: 'ASC' } });
  },

  async findById(id: string): Promise<Category | null> {
    return categoryRepository().findOne({ where: { id } });
  },
};
