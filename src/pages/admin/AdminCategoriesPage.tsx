import React, { useEffect, useState } from 'react';
import { Modal } from '../../components/common/Modal';
import { AdminLayout } from '../../components/layouts/AdminLayout';
import { useAppState } from '../../context/AppStateContext';
import { formatEventCount } from '../../lib/eventFormatting';

export function AdminCategoriesPage() {
  const { categories, events, ensureCollectionLoaded, toggleCategory, addCategory } =
    useAppState();

  useEffect(() => {
    void ensureCollectionLoaded('categories');
    void ensureCollectionLoaded('events');
  }, [ensureCollectionLoaded]);
  const [addOpen, setAddOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await addCategory(name, description);
      setName('');
      setDescription('');
      setAddOpen(false);
    } catch {
      // handled by toast or ignored
    }
  };

  return (
    <AdminLayout
      title="Event Categories"
      breadcrumb="Categories"
      subtitle="Organize homepage discovery chips and organizer submission tags."
      actions={
        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className="px-gutter-sm py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-label text-label-sm"
        >
          + Add Category
        </button>
      }
    >
      {categories.length === 0 ? (
        <div className="p-gutter-xl rounded-md bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-center font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
          No categories stored in Cloud Firestore yet. Click &ldquo;+ Add Category&rdquo; to create your first category.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-md">
          {categories.map((cat) => {
            const count = events.filter((e) => e.category === cat.name).length;
            return (
              <div
                key={cat.id}
                className="p-gutter-md rounded-md bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant flex items-start justify-between gap-gutter-md"
              >
                <div className="flex flex-col gap-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="font-title text-title-md">{cat.name}</p>
                    <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {formatEventCount(count)}
                    </span>
                  </div>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {cat.description}
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={cat.enabled}
                  onChange={() => void toggleCategory(cat.id)}
                  aria-label={`Enable ${cat.name}`}
                  className="rounded text-light-primary focus:ring-light-primary mt-1"
                />
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add Event Category"
        subtitle="Create a discovery chip for students and organizers."
      >
        <form onSubmit={handleAdd} className="flex flex-col gap-gutter-md">
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-md">Category Name *</span>
            <input
              required
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Research Colloquia"
              className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-md">Description</span>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short summary for moderators"
              className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
            />
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAddOpen(false)}
              className="px-4 py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md"
            >
              Add Category
            </button>
          </div>
        </form>
      </Modal>
    </AdminLayout>
  );
}
