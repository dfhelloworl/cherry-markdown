/**
 * Copyright (C) 2021 Tencent.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
import { createElement } from '../utils/dom';
import { isBrowser } from '../utils/env';
/**
 * 悬浮目录
 */
export default class Toc {
  constructor(options) {
    this.$cherry = options.$cherry;
    this.editor = options.$cherry.editor.editor;
    this.tocStr = '';
    this.updateLocationHash = options.updateLocationHash ?? true;
    this.defaultModel = options.defaultModel ?? 'full';
    this.showAutoNumber = options.showAutoNumber ?? false;
    this.position = options.position ?? 'absolute';
    this.cssText = options.cssText ?? '';
    this.expandedNodes = new Map();
    this.highlightTimer = null;
    this.init();
  }

  init() {
    this.drawDom();
    this.timer = setTimeout(() => {
      this.updateTocList();
      this.$switchModel(this.model);
    }, 300);
    this.$cherry.$event.on('afterChange', () => {
      clearTimeout(this.timer);
      this.timer = setTimeout(() => {
        this.updateTocList();
        this.$switchModel(this.model);
      }, 300);
    });
    this.$switchModel(this.getModelFromLocalStorage());
  }

  getModelFromLocalStorage() {
    if (typeof localStorage === 'undefined') {
      return this.defaultModel;
    }
    return localStorage.getItem('cherry-toc-model') || this.defaultModel;
  }

  setModelToLocalStorage(model) {
    if (typeof localStorage === 'undefined') {
      return;
    }
    localStorage.setItem('cherry-toc-model', model);
  }

  drawDom() {
    const tocDom = createElement(
      'div',
      `cherry-flex-toc cherry-flex-toc__pure${this.showAutoNumber ? ' auto-num' : ''}`,
    );
    if (this.position === 'fixed') {
      tocDom.classList.add('cherry-flex-toc__fixed');
    }

    if (this.cssText.length > 0) {
      tocDom.style.cssText = this.cssText;
    }

    const tocHead = createElement('div', 'cherry-toc-head');
    const tocTitle = createElement('span', 'cherry-toc-title');
    tocTitle.append(this.$cherry.locale.toc);
    const tocClose = createElement('i', 'ch-icon ch-icon-chevronsRight');
    const tocOpen = createElement('i', 'ch-icon ch-icon-chevronsLeft');
    this.tocClose = tocClose;
    this.tocOpen = tocOpen;
    tocHead.appendChild(tocTitle);
    tocHead.appendChild(tocClose);
    tocHead.appendChild(tocOpen);
    tocDom.appendChild(tocHead);
    const tocListDom = createElement('div', 'cherry-toc-list');
    this.tocListDom = tocListDom;
    tocDom.appendChild(tocListDom);
    this.tocDom = tocDom;
    this.$cherry.wrapperDom.appendChild(tocDom);
    this.bindClickEvent();
  }

  bindClickEvent() {
    this.tocDom.addEventListener('click', (e) => {
      const toggleBtn = this.$getClosestNode(e.target, 'I', 'cherry-toc-toggle');
      if (toggleBtn !== false) {
        e.stopPropagation();
        this.toggleNode(toggleBtn);
        return;
      }

      const a = this.$getClosestNode(e.target, 'A');
      if (a === false) {
        return;
      }
      if (/cherry-toc-one-a/.test(a.className)) {
        const { id, index } = a.dataset;
        if (this.$cherry.status.previewer === 'hide') {
          const searcher = this.$cherry.editor.editor.getSearchCursor(
            /(?:^|\n)\n*((?:[ \t\u00a0]*#{1,6}).+?|(?:[ \t\u00a0]*.+)\n(?:[ \t\u00a0]*[=]+|[-]+))(?=$|\n)/g,
          );
          for (let i = 0; i <= index; i++) {
            searcher.findNext();
          }
          const target = searcher.from();
          this.$cherry.editor.scrollToLineNum(target.line, target.line + 1, 0);
        } else {
          this.$cherry.previewer.scrollToHeadByIndex(+index);
          this.highlightHeader(+index);
        }
        if (this.updateLocationHash) {
          location.href = id;
        }
      }
    });
    this.tocClose.addEventListener('click', (e) => {
      this.$switchModel('pure');
      this.setModelToLocalStorage('pure');
    });
    this.tocOpen.addEventListener('click', (e) => {
      this.$switchModel('full');
      this.setModelToLocalStorage('full');
    });
    if (isBrowser()) {
      window.addEventListener('resize', () => {
        this.$switchModel(this.model);
      });
    }
    this.$cherry.$event.on('onScroll', () => {
      this.updateTocList(true);
    });
    const scrollDom = this.$cherry.previewer.getDomCanScroll();
    if (scrollDom.nodeName === 'HTML') {
      window.addEventListener('scroll', () => {
        this.updateTocList(true);
      });
    } else {
      scrollDom.addEventListener('scroll', () => {
        this.updateTocList(true);
      });
    }
  }

  toggleNode(toggleBtn) {
    const li = toggleBtn.closest('.cherry-toc-tree-item');
    if (!li) return;

    const { nodeId } = li.dataset;
    const isExpanded = !li.classList.contains('collapsed');

    if (isExpanded) {
      li.classList.add('collapsed');
      this.expandedNodes.set(nodeId, false);
    } else {
      li.classList.remove('collapsed');
      this.expandedNodes.set(nodeId, true);
    }
  }

  highlightHeader(index) {
    if (this.highlightTimer) {
      clearTimeout(this.highlightTimer);
    }

    const headList = this.$cherry.previewer.getDomContainer().querySelectorAll('h1,h2,h3,h4,h5,h6,h7,h8');
    const targetHeader = headList[index];

    if (targetHeader) {
      targetHeader.classList.add('cherry-toc-highlight');
      this.highlightTimer = setTimeout(() => {
        targetHeader.classList.remove('cherry-toc-highlight');
      }, 1000);
    }
  }

  $getClosestNode(node, targetNodeName, className = null) {
    if (!node || !node.tagName) {
      return false;
    }
    if (node.tagName === targetNodeName && (!className || node.classList.contains(className))) {
      return node;
    }
    if (node.parentNode.tagName === 'BODY') {
      return false;
    }
    return this.$getClosestNode(node.parentNode, targetNodeName, className);
  }

  buildTree(tocList) {
    const root = { children: [], level: 0 };
    const stack = [root];

    tocList.forEach((item, index) => {
      const node = { ...item, index, children: [] };

      while (stack.length > 1 && stack[stack.length - 1].level >= item.level) {
        stack.pop();
      }

      const parent = stack[stack.length - 1];
      parent.children.push(node);
      stack.push(node);
    });

    return root.children;
  }

  renderTreeItem(node, isLast = false) {
    const { id, level, text, index, isInBlockquote, children } = node;
    const hasChildren = children && children.length > 0;
    const nodeId = `toc-node-${id}`;

    const $text = text.replace(/<sup class="cherry-footnote-number">.*?<\/sup>/g, '').replace(/<a .+?<\/a>/g, '');
    const title = $text.replace(/<[^>]+?>/g, '');
    const isInBlockquoteIcon = isInBlockquote
      ? '<i class="cherry-toc-in-blockquote ch-icon ch-icon-blockquote"></i>'
      : '';

    const isExpanded = this.expandedNodes.get(nodeId) !== false;

    let html = `<li class="cherry-toc-tree-item ${hasChildren && !isExpanded ? 'collapsed' : ''}" data-node-id="${nodeId}">`;

    if (hasChildren) {
      html += `<i class="cherry-toc-toggle ch-icon ch-icon-chevronDown"></i>`;
    } else {
      html += `<span class="cherry-toc-no-toggle"></span>`;
    }

    html += `<a class="cherry-toc-one-a cherry-toc-one-a__${level > 5 ? 5 : level}"
      title="${title}"
      data-index="${index}"
      data-id="#${id}"
      data-in-blockquote="${isInBlockquoteIcon ? 'true' : 'false'}"
      >${isInBlockquoteIcon} ${$text}</a>`;

    if (hasChildren) {
      html += '<ul class="cherry-toc-tree-children">';
      children.forEach((child, idx) => {
        html += this.renderTreeItem(child, idx === children.length - 1);
      });
      html += '</ul>';
    }

    html += '</li>';
    return html;
  }

  renderTree(tocList) {
    const tree = this.buildTree(tocList);
    let html = '<ul class="cherry-toc-tree">';
    tree.forEach((node, index) => {
      html += this.renderTreeItem(node, index === tree.length - 1);
    });
    html += '</ul>';
    return html;
  }

  makeHtmlStringToNode(newHtml) {
    let tmpDiv = null;
    if (typeof window.DOMParser !== 'undefined') {
      const parser = new DOMParser();
      const doc = parser.parseFromString(newHtml, 'text/html');
      tmpDiv = doc.querySelector('body');
    } else {
      tmpDiv = document.createElement('div');
      tmpDiv.innerHTML = newHtml;
    }
    return tmpDiv ? tmpDiv.firstChild : null;
  }

  updateTocList(onlyScroll = false) {
    if (onlyScroll === true) {
      // do nothing
    } else {
      const tocList = this.$cherry.getToc();
      let tocStr = '';
      tocList.map((item) => {
        const { level, text, isInBlockquote } = item;
        tocStr += `${level}${text}${isInBlockquote}`;
        return item;
      });
      tocStr = this.$cherry.engine.hash(tocStr);
      if (this.tocStr !== tocStr) {
        this.tocStr = tocStr;
        if (tocList.length === 0) {
          this.tocListDom.innerHTML = '';
        } else {
          const treeHtml = this.renderTree(tocList);
          this.tocListDom.innerHTML = treeHtml;
        }
      }
    }

    if (this.$cherry.status.previewer === 'hide') {
      // 似乎没有特别好的办法，先欠着
    } else {
      const scrollDom = this.$cherry.previewer.getDomCanScroll();
      const minY = scrollDom.nodeName === 'HTML' ? 0 : scrollDom.getBoundingClientRect().y;
      const headList = this.$cherry.previewer.getDomContainer().querySelectorAll('h1,h2,h3,h4,h5,h6,h7,h8');
      let index = 0;
      for (; index < headList.length; index++) {
        const { y } = headList[index].getBoundingClientRect();
        if (y > minY + 20) {
          break;
        }
      }
      index = index > 0 ? index - 1 : index;
      this.tocListDom.querySelectorAll('.cherry-toc-one-a').forEach((item, key) => {
        const itemIndex = +item.dataset.index;
        if (itemIndex === index) {
          item.classList.add('current');
          this.expandToNode(item);
        } else {
          item.classList.remove('current');
        }
      });
    }
  }

  expandToNode(aElement) {
    let parent = aElement.closest('.cherry-toc-tree-item');
    while (parent) {
      if (parent.classList.contains('collapsed')) {
        parent.classList.remove('collapsed');
        const { nodeId } = parent.dataset;
        this.expandedNodes.set(nodeId, true);
      }
      parent = parent.parentElement.closest('.cherry-toc-tree-item');
    }
  }

  $switchModel(model = 'pure') {
    this.model = model;
    const targetClassName = `cherry-flex-toc__${model}`;
    if (!this.tocDom.classList.contains(targetClassName)) {
      this.tocDom.classList.remove(`cherry-flex-toc__pure`);
      this.tocDom.classList.remove(`cherry-flex-toc__full`);
      this.tocDom.classList.add(targetClassName);
    }
    const list = this.tocListDom.querySelectorAll('.cherry-toc-one-a');
    if (list.length > 0) {
      let targetHeight = 28;
      if (model === 'pure') {
        const { height } = this.tocListDom.getBoundingClientRect();
        const minHeight = Math.floor((height - list.length * 3) / list.length);
        targetHeight = minHeight < 3 ? 3 : minHeight > 10 ? 10 : minHeight;
      }
      for (let i = 0; i < list.length; i++) {
        if (list[i].style.height !== `${targetHeight}px`) {
          list[i].style.height = `${targetHeight}px`;
        }
      }
    }
  }
}
