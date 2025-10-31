import { describe, it, expect } from 'vitest';
import { ResourceUrl } from './resource-url';
import { UUID } from '@intterra/shared-domain/value-objects';
import { BadValueError } from '@intterra/errors';

describe('ResourceUrl', () => {
  const incidentId = new UUID();
  const createdBy = new UUID();
  const updatedBy = new UUID();

  describe('create', () => {
    it('should create a resource URL with valid attributes', () => {
      const resourceUrl = ResourceUrl.create(
        {
          incidentId,
          name: 'Fire Map',
          link: 'https://example.com/fire-map',
        },
        createdBy,
        updatedBy,
      );

      expect(resourceUrl).toBeInstanceOf(ResourceUrl);
      expect(resourceUrl.incidentId).toBe(incidentId);
      expect(resourceUrl.name).toBe('Fire Map');
      expect(resourceUrl.link).toBe('https://example.com/fire-map');
      expect(resourceUrl.createdBy).toBe(createdBy);
      expect(resourceUrl.updatedBy).toBe(updatedBy);
    });

    it('should trim whitespace from name and link', () => {
      const resourceUrl = ResourceUrl.create(
        {
          incidentId,
          name: '  Fire Map  ',
          link: '  https://example.com/fire-map  ',
        },
        createdBy,
        updatedBy,
      );

      expect(resourceUrl.name).toBe('Fire Map');
      expect(resourceUrl.link).toBe('https://example.com/fire-map');
    });

    it('should throw BadValueError if name is empty', () => {
      expect(() => {
        ResourceUrl.create(
          {
            incidentId,
            name: '',
            link: 'https://example.com/fire-map',
          },
          createdBy,
          updatedBy,
        );
      }).toThrow(BadValueError);

      expect(() => {
        ResourceUrl.create(
          {
            incidentId,
            name: '',
            link: 'https://example.com/fire-map',
          },
          createdBy,
          updatedBy,
        );
      }).toThrow('Resource URL name cannot be empty');
    });

    it('should throw BadValueError if name is only whitespace', () => {
      expect(() => {
        ResourceUrl.create(
          {
            incidentId,
            name: '   ',
            link: 'https://example.com/fire-map',
          },
          createdBy,
          updatedBy,
        );
      }).toThrow(BadValueError);
    });

    it('should throw BadValueError if link is empty', () => {
      expect(() => {
        ResourceUrl.create(
          {
            incidentId,
            name: 'Fire Map',
            link: '',
          },
          createdBy,
          updatedBy,
        );
      }).toThrow(BadValueError);

      expect(() => {
        ResourceUrl.create(
          {
            incidentId,
            name: 'Fire Map',
            link: '',
          },
          createdBy,
          updatedBy,
        );
      }).toThrow('Resource URL link cannot be empty');
    });

    it('should throw BadValueError if link is only whitespace', () => {
      expect(() => {
        ResourceUrl.create(
          {
            incidentId,
            name: 'Fire Map',
            link: '   ',
          },
          createdBy,
          updatedBy,
        );
      }).toThrow(BadValueError);
    });

    it('should handle various URL formats', () => {
      const urls = [
        'https://example.com',
        'http://example.com',
        'https://example.com/path/to/resource',
        'https://example.com:8080/resource',
        'https://example.com/resource?param=value',
        'https://subdomain.example.com/resource',
      ];

      urls.forEach((url) => {
        const resourceUrl = ResourceUrl.create(
          {
            incidentId,
            name: 'Test Resource',
            link: url,
          },
          createdBy,
          updatedBy,
        );

        expect(resourceUrl.link).toBe(url);
      });
    });

    it('should handle special characters in name', () => {
      const namesWithSpecialChars = [
        'Fire Map & Resources',
        'Map (Official)',
        'Map - Version 2.0',
        'Map: Updated',
        'Map/Resources',
      ];

      namesWithSpecialChars.forEach((name) => {
        const resourceUrl = ResourceUrl.create(
          {
            incidentId,
            name,
            link: 'https://example.com',
          },
          createdBy,
          updatedBy,
        );

        expect(resourceUrl.name).toBe(name);
      });
    });
  });

  describe('updateName', () => {
    it('should update the name successfully', () => {
      const resourceUrl = ResourceUrl.create(
        {
          incidentId,
          name: 'Original Name',
          link: 'https://example.com',
        },
        createdBy,
        updatedBy,
      );

      const actorId = new UUID();
      resourceUrl.updateName('Updated Name', actorId);

      expect(resourceUrl.name).toBe('Updated Name');
      expect(resourceUrl.updatedBy).toBe(actorId);
    });

    it('should trim whitespace from new name', () => {
      const resourceUrl = ResourceUrl.create(
        {
          incidentId,
          name: 'Original Name',
          link: 'https://example.com',
        },
        createdBy,
        updatedBy,
      );

      resourceUrl.updateName('  Updated Name  ', new UUID());

      expect(resourceUrl.name).toBe('Updated Name');
    });

    it('should throw BadValueError if new name is empty', () => {
      const resourceUrl = ResourceUrl.create(
        {
          incidentId,
          name: 'Original Name',
          link: 'https://example.com',
        },
        createdBy,
        updatedBy,
      );

      expect(() => {
        resourceUrl.updateName('', new UUID());
      }).toThrow(BadValueError);

      expect(() => {
        resourceUrl.updateName('', new UUID());
      }).toThrow('Resource URL name cannot be empty');
    });

    it('should throw BadValueError if new name is only whitespace', () => {
      const resourceUrl = ResourceUrl.create(
        {
          incidentId,
          name: 'Original Name',
          link: 'https://example.com',
        },
        createdBy,
        updatedBy,
      );

      expect(() => {
        resourceUrl.updateName('   ', new UUID());
      }).toThrow(BadValueError);
    });

    it('should not change the name if update throws', () => {
      const resourceUrl = ResourceUrl.create(
        {
          incidentId,
          name: 'Original Name',
          link: 'https://example.com',
        },
        createdBy,
        updatedBy,
      );

      try {
        resourceUrl.updateName('', new UUID());
      } catch (e) {
        // Expected error
      }

      expect(resourceUrl.name).toBe('Original Name');
    });
  });

  describe('updateLink', () => {
    it('should update the link successfully', () => {
      const resourceUrl = ResourceUrl.create(
        {
          incidentId,
          name: 'Fire Map',
          link: 'https://example.com/old',
        },
        createdBy,
        updatedBy,
      );

      const actorId = new UUID();
      resourceUrl.updateLink('https://example.com/new', actorId);

      expect(resourceUrl.link).toBe('https://example.com/new');
      expect(resourceUrl.updatedBy).toBe(actorId);
    });

    it('should trim whitespace from new link', () => {
      const resourceUrl = ResourceUrl.create(
        {
          incidentId,
          name: 'Fire Map',
          link: 'https://example.com/old',
        },
        createdBy,
        updatedBy,
      );

      resourceUrl.updateLink('  https://example.com/new  ', new UUID());

      expect(resourceUrl.link).toBe('https://example.com/new');
    });

    it('should throw BadValueError if new link is empty', () => {
      const resourceUrl = ResourceUrl.create(
        {
          incidentId,
          name: 'Fire Map',
          link: 'https://example.com/old',
        },
        createdBy,
        updatedBy,
      );

      expect(() => {
        resourceUrl.updateLink('', new UUID());
      }).toThrow(BadValueError);

      expect(() => {
        resourceUrl.updateLink('', new UUID());
      }).toThrow('Resource URL link cannot be empty');
    });

    it('should throw BadValueError if new link is only whitespace', () => {
      const resourceUrl = ResourceUrl.create(
        {
          incidentId,
          name: 'Fire Map',
          link: 'https://example.com/old',
        },
        createdBy,
        updatedBy,
      );

      expect(() => {
        resourceUrl.updateLink('   ', new UUID());
      }).toThrow(BadValueError);
    });

    it('should not change the link if update throws', () => {
      const resourceUrl = ResourceUrl.create(
        {
          incidentId,
          name: 'Fire Map',
          link: 'https://example.com/old',
        },
        createdBy,
        updatedBy,
      );

      try {
        resourceUrl.updateLink('', new UUID());
      } catch (e) {
        // Expected error
      }

      expect(resourceUrl.link).toBe('https://example.com/old');
    });
  });

  describe('getters', () => {
    it('should return incidentId from getter', () => {
      const resourceUrl = ResourceUrl.create(
        {
          incidentId,
          name: 'Fire Map',
          link: 'https://example.com',
        },
        createdBy,
        updatedBy,
      );

      expect(resourceUrl.incidentId).toBe(incidentId);
      expect(resourceUrl.incidentId.attributes.value).toBe(incidentId.attributes.value);
    });

    it('should return name from getter', () => {
      const resourceUrl = ResourceUrl.create(
        {
          incidentId,
          name: 'Fire Map',
          link: 'https://example.com',
        },
        createdBy,
        updatedBy,
      );

      expect(resourceUrl.name).toBe('Fire Map');
    });

    it('should return link from getter', () => {
      const resourceUrl = ResourceUrl.create(
        {
          incidentId,
          name: 'Fire Map',
          link: 'https://example.com',
        },
        createdBy,
        updatedBy,
      );

      expect(resourceUrl.link).toBe('https://example.com');
    });
  });

  describe('entity metadata', () => {
    it('should have correct entity metadata after creation', () => {
      const resourceUrl = ResourceUrl.create(
        {
          incidentId,
          name: 'Fire Map',
          link: 'https://example.com',
        },
        createdBy,
        updatedBy,
      );

      expect(resourceUrl.id).toBeInstanceOf(UUID);
      expect(resourceUrl.createdBy).toBe(createdBy);
      expect(resourceUrl.updatedBy).toBe(updatedBy);
      expect(resourceUrl.createdAt).toBeInstanceOf(Date);
      expect(resourceUrl.updatedAt).toBeInstanceOf(Date);
    });

    it('should update updatedAt timestamp when updating name', async () => {
      const resourceUrl = ResourceUrl.create(
        {
          incidentId,
          name: 'Original Name',
          link: 'https://example.com',
        },
        createdBy,
        updatedBy,
      );

      const originalUpdatedAt = resourceUrl.updatedAt;

      // Wait to ensure timestamp difference
      await new Promise((resolve) => setTimeout(resolve, 10));

      resourceUrl.updateName('New Name', new UUID());

      expect(resourceUrl.updatedAt.getTime()).toBeGreaterThan(originalUpdatedAt.getTime());
    });

    it('should update updatedAt timestamp when updating link', async () => {
      const resourceUrl = ResourceUrl.create(
        {
          incidentId,
          name: 'Fire Map',
          link: 'https://example.com/old',
        },
        createdBy,
        updatedBy,
      );

      const originalUpdatedAt = resourceUrl.updatedAt;

      // Wait to ensure timestamp difference
      await new Promise((resolve) => setTimeout(resolve, 10));

      resourceUrl.updateLink('https://example.com/new', new UUID());

      expect(resourceUrl.updatedAt.getTime()).toBeGreaterThan(originalUpdatedAt.getTime());
    });
  });
});
