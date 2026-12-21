/**
 * EDGE Store - Interactive 5-Step Order Wizard
 */
(() => {
  const { STUDIO_WHATSAPP_NUMBER, escapeHtml, safeImageSource, safeColor } = window.EdgeConfig;

  function initOrderWizard() {
    const stepIndicators = document.querySelectorAll('.wizard-stepper .step-indicator');
    const stepPanes = document.querySelectorAll('.wizard-step-pane');
    if (stepIndicators.length === 0 || stepPanes.length === 0) return;

    const orderState = {
      currentStep: 1,
      selectedService: null,
      colors: {
        primary: '#0A58CA',
        secondary: '#0056F6',
        accent: '#22D3EE'
      },
      uploadedFiles: [],
      contact: {
        name: '',
        phone: '',
        email: '',
        brandName: ''
      },
      serviceDetails: {}
    };

    const btnPrev = document.getElementById('wizard-prev-btn');
    const btnNext = document.getElementById('wizard-next-btn');
    const serviceCards = document.querySelectorAll('.service-choice-item');
    const subServiceSelect = document.getElementById('sub-service-select');
    const summaryContent = document.getElementById('order-summary-content');

    function goToStep(stepNumber) {
      if (stepNumber < 1 || stepNumber > 5) return;
      orderState.currentStep = stepNumber;

      stepIndicators.forEach((ind, index) => {
        const stepIdx = index + 1;
        ind.classList.remove('active', 'completed');
        if (stepIdx === stepNumber) ind.classList.add('active');
        else if (stepIdx < stepNumber) ind.classList.add('completed');
      });

      stepPanes.forEach((pane) => {
        const paneStep = parseInt(pane.getAttribute('data-step'), 10);
        pane.classList.toggle('active', paneStep === stepNumber);
      });

      if (!btnPrev || !btnNext) return;
      if (stepNumber === 1) {
        btnPrev.style.display = 'none';
        btnNext.innerHTML = 'التالي: الألوان والمراجع <i class="fa-solid fa-arrow-left"></i>';
        btnNext.style.display = 'inline-flex';
      } else if (stepNumber === 2) {
        btnPrev.style.display = 'inline-flex';
        btnNext.innerHTML = 'التالي: بيانات التواصل <i class="fa-solid fa-arrow-left"></i>';
        btnNext.style.display = 'inline-flex';
      } else if (stepNumber === 3) {
        btnPrev.style.display = 'inline-flex';
        btnNext.innerHTML = 'التالي: تفاصيل طلبك <i class="fa-solid fa-arrow-left"></i>';
        btnNext.style.display = 'inline-flex';
      } else if (stepNumber === 4) {
        btnPrev.style.display = 'inline-flex';
        btnNext.innerHTML = 'مراجعة وتأكيد الطلب <i class="fa-solid fa-check"></i>';
        btnNext.style.display = 'inline-flex';
        activateConditionalForm();
      } else if (stepNumber === 5) {
        btnPrev.style.display = 'inline-flex';
        btnNext.style.display = 'none';
        buildOrderSummary();
      }
    }

    async function updateSubServices(catId) {
      if (!subServiceSelect) return;
      let packages = window.EdgeStorePricing.getPackages();
      if (!packages || packages.length === 0) {
        packages = await window.EdgeStorePricing.fetchPublicPackages();
      }

      const catPackages = packages.filter(p => p.category === catId);
      subServiceSelect.innerHTML = `<option value="">-- اختر الباقة المحددة أو اختر باقة مخصصة --</option>`;
      catPackages.forEach(pkg => {
        const opt = document.createElement('option');
        opt.value = pkg._id || pkg.id;
        opt.textContent = `${pkg.name} (${pkg.price} ${pkg.currency || 'ج.م'})`;
        subServiceSelect.appendChild(opt);
      });

      const customOpt = document.createElement('option');
      customOpt.value = catId + '-custom';
      customOpt.textContent = `طلب مخصص حسب مواصفاتي (سعر تفصيلي)`;
      subServiceSelect.appendChild(customOpt);
    }

    function selectPackageAndGoToWizard(pkg) {
      orderState.selectedService = pkg;
      serviceCards.forEach(item => {
        item.classList.toggle('selected', item.getAttribute('data-service-id') === pkg.categoryId);
      });
      if (subServiceSelect) {
        updateSubServices(pkg.categoryId).then(() => {
          subServiceSelect.value = pkg.id;
        });
      }
      goToStep(2);
      document.getElementById('order-wizard-section')?.scrollIntoView({ behavior: 'smooth' });
    }

    function requestSpecificCategory(catId, projectTitle) {
      const wizardCatMap = {
        packaging: 'print',
        print: 'print',
        certificates: 'print',
        branding: 'branding',
        profiles: 'branding'
      };
      const mappedCategoryId = wizardCatMap[catId] ||
        (catId === 'social' || catId === 'print' || catId === 'branding' ? catId : 'social');
      selectPackageAndGoToWizard({
        id: mappedCategoryId + '-custom',
        categoryId: mappedCategoryId,
        name: `طلب مخصص مستوحى من: ${projectTitle}`,
        price: 'حسب التفاصيل'
      });
    }

    window.selectPackageAndGoToWizard = selectPackageAndGoToWizard;
    window.requestSpecificCategory = requestSpecificCategory;

    function validateCurrentStep() {
      if (orderState.currentStep === 1) {
        if (!orderState.selectedService) {
          alert('يرجى اختيار نوع الخدمة أو الباقة المطلوبة للمتابعة.');
          return false;
        }
        return true;
      }
      if (orderState.currentStep === 2) {
        saveColorsFromInputs();
        return true;
      }
      if (orderState.currentStep === 3) {
        const name = document.getElementById('client-name')?.value.trim();
        const phone = document.getElementById('client-phone')?.value.trim();
        if (!name) {
          alert('يرجى كتابة الاسم الكريم للمتابعة.');
          document.getElementById('client-name')?.focus();
          return false;
        }
        if (!phone || phone.length < 8) {
          alert('يرجى كتابة رقم هاتف / واتساب صحيح للتواصل وتأكيد الطلب.');
          document.getElementById('client-phone')?.focus();
          return false;
        }
        orderState.contact.name = name;
        orderState.contact.phone = phone;
        orderState.contact.email = document.getElementById('client-email')?.value.trim() || 'غير محدد';
        orderState.contact.brandName = document.getElementById('client-brand')?.value.trim() || 'غير محدد';
        return true;
      }
      if (orderState.currentStep === 4) {
        saveServiceDetails();
        return true;
      }
      return true;
    }

    stepIndicators.forEach((ind) => {
      ind.addEventListener('click', () => {
        const targetStep = parseInt(ind.getAttribute('data-step-target'), 10);
        if (targetStep < orderState.currentStep || validateCurrentStep()) {
          goToStep(targetStep);
        }
      });
    });

    btnNext?.addEventListener('click', () => {
      if (validateCurrentStep()) goToStep(orderState.currentStep + 1);
    });
    btnPrev?.addEventListener('click', () => goToStep(orderState.currentStep - 1));

    serviceCards.forEach(card => {
      card.addEventListener('click', () => {
        serviceCards.forEach(c => c.classList.remove('selected'));
        card.classList.add('selected');
        const catId = card.getAttribute('data-service-id');
        const catName = card.getAttribute('data-service-name');
        const basePrice = card.getAttribute('data-base-price');

        orderState.selectedService = {
          categoryId: catId,
          categoryName: catName,
          id: catId + '-custom',
          name: `خدمة ${catName}`,
          price: basePrice
        };
        updateSubServices(catId);
      });
    });

    subServiceSelect?.addEventListener('change', (e) => {
      const val = e.target.value;
      if (!val || !orderState.selectedService) return;
      const packages = window.EdgeStorePricing.getPackages();
      const pkg = packages.find(p => (p._id || p.id) == val);
      if (pkg) {
        orderState.selectedService.id = pkg._id || pkg.id;
        orderState.selectedService.name = pkg.name;
        orderState.selectedService.price = pkg.price;
      } else {
        orderState.selectedService.id = val;
        orderState.selectedService.name = 'طلب مخصص';
        orderState.selectedService.price = 'حسب الاتفاق';
      }
    });

    // Color picker binding
    const primaryPicker = document.getElementById('color-primary');
    const primaryHex = document.getElementById('hex-primary');
    const secondaryPicker = document.getElementById('color-secondary');
    const secondaryHex = document.getElementById('hex-secondary');
    const accentPicker = document.getElementById('color-accent');
    const accentHex = document.getElementById('hex-accent');

    function bindColorSlot(picker, hex, key) {
      if (!picker || !hex) return;
      picker.addEventListener('input', () => {
        hex.value = picker.value.toUpperCase();
        orderState.colors[key] = picker.value;
      });
      hex.addEventListener('input', () => {
        const val = hex.value.trim();
        if (/^#[0-9a-f]{6}$/i.test(val)) {
          picker.value = val;
          orderState.colors[key] = val;
        }
      });
    }

    bindColorSlot(primaryPicker, primaryHex, 'primary');
    bindColorSlot(secondaryPicker, secondaryHex, 'secondary');
    bindColorSlot(accentPicker, accentHex, 'accent');

    document.querySelectorAll('.preset-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        const c1 = chip.getAttribute('data-c1');
        const c2 = chip.getAttribute('data-c2');
        const c3 = chip.getAttribute('data-c3');
        if (primaryPicker && primaryHex && c1) {
          primaryPicker.value = c1; primaryHex.value = c1.toUpperCase(); orderState.colors.primary = c1;
        }
        if (secondaryPicker && secondaryHex && c2) {
          secondaryPicker.value = c2; secondaryHex.value = c2.toUpperCase(); orderState.colors.secondary = c2;
        }
        if (accentPicker && accentHex && c3) {
          accentPicker.value = c3; accentHex.value = c3.toUpperCase(); orderState.colors.accent = c3;
        }
      });
    });

    function saveColorsFromInputs() {
      if (primaryPicker) orderState.colors.primary = primaryPicker.value;
      if (secondaryPicker) orderState.colors.secondary = secondaryPicker.value;
      if (accentPicker) orderState.colors.accent = accentPicker.value;
    }

    // File Dropzone + Compression
    const dropzone = document.getElementById('file-dropzone');
    const fileInput = document.getElementById('brand-file-input');
    const filesListContainer = document.getElementById('uploaded-files-list');

    dropzone?.addEventListener('click', () => fileInput?.click());
    ['dragenter', 'dragover'].forEach(evt => {
      dropzone?.addEventListener(evt, (e) => {
        e.preventDefault();
        dropzone.classList.add('drag-over');
      });
    });
    ['dragleave', 'drop'].forEach(evt => {
      dropzone?.addEventListener(evt, (e) => {
        e.preventDefault();
        dropzone.classList.remove('drag-over');
      });
    });
    dropzone?.addEventListener('drop', (e) => {
      if (e.dataTransfer?.files) handleFiles(e.dataTransfer.files);
    });
    fileInput?.addEventListener('change', (e) => {
      if (e.target.files) handleFiles(e.target.files);
    });

    function compressImageIfNeeded(file) {
      return new Promise((resolve) => {
        if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') {
          const reader = new FileReader();
          reader.onload = (e) => resolve(e.target.result);
          reader.onerror = () => resolve(null);
          reader.readAsDataURL(file);
          return;
        }

        const reader = new FileReader();
        reader.onload = (e) => {
          const img = new Image();
          img.onload = () => {
            const maxDimension = 1400;
            let w = img.width;
            let h = img.height;
            if (w > maxDimension || h > maxDimension) {
              if (w > h) {
                h = Math.round((h * maxDimension) / w);
                w = maxDimension;
              } else {
                w = Math.round((w * maxDimension) / h);
                h = maxDimension;
              }
            }
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            canvas.getContext('2d')?.drawImage(img, 0, 0, w, h);
            resolve(canvas.toDataURL('image/jpeg', 0.82));
          };
          img.onerror = () => resolve(e.target.result);
          img.src = e.target.result;
        };
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(file);
      });
    }

    async function handleFiles(files) {
      for (const file of Array.from(files)) {
        if (file.size > 15 * 1024 * 1024) {
          alert(`الملف "${file.name}" حجمه كبير جداً (أكبر من 15MB). يرجى تقليل حجمه أو إرساله عبر واتساب.`);
          continue;
        }
        const dataUrl = await compressImageIfNeeded(file);
        orderState.uploadedFiles.push({
          name: file.name,
          type: file.type || 'application/octet-stream',
          size: file.size,
          data: dataUrl
        });
      }
      renderFilesList();
    }

    function renderFilesList() {
      if (!filesListContainer) return;
      filesListContainer.innerHTML = '';
      orderState.uploadedFiles.forEach((fileItem, index) => {
        const fileName = typeof fileItem === 'string' ? fileItem : fileItem.name;
        const isImg = typeof fileItem === 'object' && fileItem.data &&
          (fileItem.type?.startsWith('image/') || fileItem.data.startsWith('data:image'));
        const item = document.createElement('div');
        item.className = 'file-item-pill';
        item.innerHTML = `
          <span style="display:flex; align-items:center; gap:0.5rem;">
            ${isImg ? `<img src="${safeImageSource(fileItem.data)}" style="width:24px; height:24px; object-fit:cover; border-radius:4px;" alt="معاينة">` : '<i class="fa-regular fa-file" style="color:var(--edge-cyan-glow);"></i>'}
            ${escapeHtml(fileName)}
          </span>
          <button type="button" class="file-remove-btn" data-index="${index}" title="حذف الملف">
            <i class="fa-solid fa-trash-can"></i>
          </button>
        `;
        filesListContainer.appendChild(item);
      });

      filesListContainer.querySelectorAll('.file-remove-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          orderState.uploadedFiles.splice(parseInt(btn.getAttribute('data-index'), 10), 1);
          renderFilesList();
        });
      });
    }

    function activateConditionalForm() {
      const catId = orderState.selectedService?.categoryId || 'social';
      document.querySelectorAll('.service-conditional-box').forEach(box => box.classList.remove('active'));
      document.getElementById(`conditional-${catId}`)?.classList.add('active');
    }

    function saveServiceDetails() {
      const catId = orderState.selectedService?.categoryId || 'social';
      const details = {};

      if (catId === 'social') {
        const platforms = Array.from(document.querySelectorAll('input[name="social-platforms"]:checked')).map(el => el.value);
        details['المنصات المطلوبة'] = platforms.length > 0 ? platforms.join('، ') : 'غير محدد';
        details['نوع المنشور'] = document.getElementById('social-format')?.value || 'بوست فردي';
        details['فكرة التصميم والمحتوى المكتوب'] = document.getElementById('social-content-text')?.value.trim() || 'سيتم إرسالها لاحقاً';
        details['الهدف من التصميم'] = document.getElementById('social-goal')?.value || 'تفاعلي وترويجي';
      } else if (catId === 'print') {
        details['نوع المطبوعة'] = document.getElementById('print-item-type')?.value || 'كارت شخصي';
        details['المقاس المطلوب'] = document.getElementById('print-dimensions')?.value.trim() || 'مقاس قياسي ستاندرد';
        details['اتجاه التصميم'] = document.getElementById('print-sides')?.value || 'وجهين';
        details['مواصفات الطباعة والخامات'] = document.getElementById('print-specs-notes')?.value.trim() || 'حسب توصية المصمم';
        details['النصوص والبيانات للطباعة'] = document.getElementById('print-content-text')?.value.trim() || 'سيتم إرسالها';
      } else if (catId === 'branding') {
        details['اسم البراند عربي / إنجليزي'] = document.getElementById('brand-full-name')?.value.trim() || orderState.contact.brandName;
        details['مجال ونشاط الشركة بالتفصيل'] = document.getElementById('brand-industry-desc')?.value.trim() || 'غير محدد';
        details['الجمهور المستهدف'] = document.getElementById('brand-target-audience')?.value.trim() || 'عام';
        details['الطابع والنمط المفضل'] = document.getElementById('brand-style-vibe')?.value || 'مودرن وعصري';
        details['حالة الشعار'] = document.getElementById('brand-logo-status')?.value || 'شعار وهوية جديدة من الصفر';
        details['ملاحظات وأفكار ملهمة'] = document.getElementById('brand-extra-notes')?.value.trim() || 'لا توجد ملاحظات إضافية';
      }
      orderState.serviceDetails = details;
    }

    function buildOrderSummary() {
      if (!summaryContent) return;
      const detailsRowsHtml = Object.entries(orderState.serviceDetails).map(([key, val]) => `
        <div class="summary-row">
          <span class="summary-key">${escapeHtml(key)}:</span>
          <span class="summary-val">${escapeHtml(val)}</span>
        </div>
      `).join('');

      const filesStr = orderState.uploadedFiles.length > 0
        ? orderState.uploadedFiles.map(f => escapeHtml(typeof f === 'string' ? f : f.name)).join('، ')
        : 'لم يتم إرفاق ملفات (سيتم إرسالها عبر الشات)';

      summaryContent.innerHTML = `
        <div class="summary-row">
          <span class="summary-key">الخدمة المختارة:</span>
          <span class="summary-val" style="color:var(--edge-cyan-glow);">${escapeHtml(orderState.selectedService?.name || 'خدمة تصميم')}</span>
        </div>
        <div class="summary-row">
          <span class="summary-key">صاحب الطلب:</span>
          <span class="summary-val">${escapeHtml(orderState.contact.name)} (${escapeHtml(orderState.contact.phone)})</span>
        </div>
        <div class="summary-row">
          <span class="summary-key">اسم المشروع / البراند:</span>
          <span class="summary-val">${escapeHtml(orderState.contact.brandName || 'غير محدد')}</span>
        </div>
        <div class="summary-row">
          <span class="summary-key">لوحة ألوان الهوية المختارة:</span>
          <span class="summary-val">
            <span style="display:inline-flex; align-items:center; gap:6px;">
              <span style="display:inline-block; width:14px; height:14px; border-radius:50%; background:${safeColor(orderState.colors.primary)};"></span> ${safeColor(orderState.colors.primary)}
              <span style="display:inline-block; width:14px; height:14px; border-radius:50%; background:${safeColor(orderState.colors.secondary)};"></span> ${safeColor(orderState.colors.secondary)}
              <span style="display:inline-block; width:14px; height:14px; border-radius:50%; background:${safeColor(orderState.colors.accent)};"></span> ${safeColor(orderState.colors.accent)}
            </span>
          </span>
        </div>
        <div class="summary-row">
          <span class="summary-key">الملفات والمرفقات:</span>
          <span class="summary-val">${filesStr}</span>
        </div>
        ${detailsRowsHtml}
        <div class="summary-row summary-total">
          <span class="summary-key" style="font-weight:700; color:var(--text-main);">السعر التقديري:</span>
          <span class="summary-val">${escapeHtml(orderState.selectedService?.price)} ج.م</span>
        </div>
      `;
    }

    function generateWhatsAppMessage() {
      let msg = `*🚀 طلب تصميم جديد عبر منصة EDGE Studio*\n------------------------------------\n`;
      msg += `*📌 الخدمة المطلوبة:* ${orderState.selectedService?.name || 'غير محدد'}\n`;
      msg += `*💰 السعر التقديري:* ${orderState.selectedService?.price} ج.م\n\n`;
      msg += `*👤 بيانات العميل:*\n• الاسم: ${orderState.contact.name}\n• الهاتف: ${orderState.contact.phone}\n• البريد: ${orderState.contact.email}\n• اسم البراند/المشروع: ${orderState.contact.brandName}\n\n`;
      msg += `*🎨 لوحة الألوان المختارة:*\n• الأساسي: ${orderState.colors.primary}\n• الثانوي: ${orderState.colors.secondary}\n• الإضاءة: ${orderState.colors.accent}\n\n`;
      msg += `*📝 تفاصيل الطلب:*\n`;
      for (const [key, val] of Object.entries(orderState.serviceDetails)) {
        msg += `• ${key}: ${val}\n`;
      }
      if (orderState.uploadedFiles.length > 0) {
        msg += `\n*📎 الملفات المرفقة:* ${orderState.uploadedFiles.map(f => typeof f === 'string' ? f : f.name).join('، ')}\n`;
      }
      msg += `\n------------------------------------\n_تم إرسال هذا الطلب عبر الموقع الرسمي لأكاديمية واستوديو EDGE_`;
      return encodeURIComponent(msg);
    }

    async function saveOrderToStorage() {
      const newOrder = {
        createdAt: new Date().toISOString(),
        dateFormatted: new Date().toLocaleDateString('ar-EG', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }),
        service: orderState.selectedService?.name || 'خدمة تصميم',
        category: orderState.selectedService?.categoryId || 'social',
        categoryName: orderState.selectedService?.categoryName || 'سوشيال ميديا',
        price: orderState.selectedService?.price || 150,
        clientName: orderState.contact.name,
        clientPhone: orderState.contact.phone,
        clientEmail: orderState.contact.email,
        brandName: orderState.contact.brandName,
        colors: { ...orderState.colors },
        uploadedFiles: [...orderState.uploadedFiles],
        details: { ...orderState.serviceDetails },
        status: 'pending',
        paymentStatus: 'unpaid'
      };

      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newOrder)
      });
      const result = await res.json();
      if (!res.ok || !result.success || !result.order) {
        throw new Error(result?.message || 'حدث خطأ في الخادم أثناء تسجيل الطلب');
      }

      newOrder.id = result.order.orderId;
      try {
        const lightOrder = {
          ...newOrder,
          uploadedFiles: (newOrder.uploadedFiles || []).map(f => ({
            name: typeof f === 'string' ? f : f.name,
            size: f.size,
            type: f.type
          }))
        };
        const orders = JSON.parse(localStorage.getItem('edge_orders') || '[]');
        orders.unshift(lightOrder);
        localStorage.setItem('edge_orders', JSON.stringify(orders.slice(0, 50)));
      } catch (e) {}
      return newOrder;
    }

    document.getElementById('btn-send-whatsapp')?.addEventListener('click', async () => {
      const whatsappWindow = window.open('about:blank', '_blank');
      try {
        await saveOrderToStorage();
      } catch (error) {
        alert(error.message || 'تعذر حفظ الطلب في الموقع؛ يمكنك متابعة الإرسال عبر واتساب.');
      }
      const waUrl = `https://wa.me/${STUDIO_WHATSAPP_NUMBER}?text=${generateWhatsAppMessage()}`;
      if (whatsappWindow) {
        whatsappWindow.opener = null;
        whatsappWindow.location.href = waUrl;
      } else {
        window.location.href = waUrl;
      }
    });

    const btnSubmitOrderDirect = document.getElementById('btn-submit-order-direct');
    btnSubmitOrderDirect?.addEventListener('click', async () => {
      const alertEl = document.getElementById('order-submit-alert');
      btnSubmitOrderDirect.disabled = true;
      btnSubmitOrderDirect.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> جاري إرسال طلبك...';
      try {
        const order = await saveOrderToStorage();
        if (alertEl) {
          alertEl.style.display = 'block';
          alertEl.style.background = 'rgba(16,185,129,0.15)';
          alertEl.style.border = '1px solid rgba(16,185,129,0.4)';
          alertEl.style.color = '#10B981';
          alertEl.style.borderRadius = '10px';
          alertEl.style.padding = '12px 16px';
          alertEl.style.marginTop = '12px';
          alertEl.innerHTML = `<i class="fa-solid fa-circle-check"></i> تم إرسال طلبك رقم <strong>${escapeHtml(order.id)}</strong> بنجاح! سيتواصل معك فريق EDGE قريباً.`;
        }
        btnSubmitOrderDirect.innerHTML = '<i class="fa-solid fa-check"></i> تم الإرسال بنجاح';
      } catch (e) {
        if (alertEl) {
          alertEl.style.display = 'block';
          alertEl.style.background = 'rgba(239,68,68,0.15)';
          alertEl.style.border = '1px solid rgba(239,68,68,0.4)';
          alertEl.style.color = '#EF4444';
          alertEl.style.borderRadius = '10px';
          alertEl.style.padding = '12px 16px';
          alertEl.style.marginTop = '12px';
          alertEl.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> حدث خطأ أثناء الإرسال. يرجى استخدام واتساب بدلاً من ذلك.';
        }
        btnSubmitOrderDirect.disabled = false;
        btnSubmitOrderDirect.innerHTML = '<i class="fa-solid fa-paper-plane"></i> تأكيد وإرسال الطلب للاستوديو الآن';
      }
    });

    const btnCopyOrder = document.getElementById('btn-copy-order');
    btnCopyOrder?.addEventListener('click', () => {
      let plainText = `طلب تصميم جديد من منصة EDGE Studio\n\n`;
      plainText += `الخدمة: ${orderState.selectedService?.name}\n`;
      plainText += `السعر: ${orderState.selectedService?.price} ج.م\n`;
      plainText += `الاسم: ${orderState.contact.name} (${orderState.contact.phone})\n`;
      plainText += `اسم المشروع: ${orderState.contact.brandName}\n`;
      plainText += `الألوان: ${orderState.colors.primary}, ${orderState.colors.secondary}, ${orderState.colors.accent}\n\nتفاصيل إضافية:\n`;
      for (const [key, val] of Object.entries(orderState.serviceDetails)) {
        plainText += `- ${key}: ${val}\n`;
      }
      navigator.clipboard.writeText(plainText).then(() => {
        const originalText = btnCopyOrder.innerHTML;
        btnCopyOrder.innerHTML = '<i class="fa-solid fa-check"></i> تم نسخ تفاصيل الطلب بنجاح!';
        setTimeout(() => { btnCopyOrder.innerHTML = originalText; }, 2500);
      });
    });

    goToStep(1);
  }

  window.EdgeStoreOrderWizard = { init: initOrderWizard };
})();
